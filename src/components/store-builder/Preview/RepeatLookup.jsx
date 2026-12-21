import React, { useState } from 'react';
import { API_BASE_URL } from '../../../services/api';
import { resolveRepeat, addRepeats } from '../../../utils/repeatOrder';

// Staff counter only: type a returning customer's mobile number, see what they got here before,
// and put it in the cart in one tap. Shows item details only. The customer's name and mobile
// still go in the order form below, like any counter order.
const RepeatLookup = ({ storeId, staffToken, categories, addToCart, isService, colors = {}, onGoToCart = null }) => {
  const [mobile, setMobile] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [found, setFound] = useState(null); // { name, rows, skipped }
  const [note, setNote] = useState('');
  const [done, setDone] = useState({}); // rows already put in the cart, so "add all" never doubles them
  const rk = (r) => r.product.id + '|' + r.variationId + '|' + r.sizeId;
  const primary = colors.primary || '#006d2f';
  const noun = isService ? 'Book again' : 'Buy again';

  const look = async (e) => {
    if (e) e.preventDefault();
    setErr(''); setNote(''); setFound(null); setDone({});
    setBusy(true);
    try {
      const r = await fetch(`${API_BASE_URL}/api/store/${storeId}/staff-orders/customer-history?mobile=${encodeURIComponent(mobile.trim())}`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { setErr('Your staff session ended. Sign in again at /staff.'); return; }
      if (!r.ok || !d.success) { setErr(d.error || 'Could not look up this customer'); return; }
      const rows = (d.data && d.data.items) || [];
      const res = resolveRepeat(rows, categories);
      setFound({ name: d.data && d.data.name, rows: res.ok, skipped: res.skipped, empty: rows.length === 0 });
    } catch (x) { setErr('Network error. Try again.'); }
    finally { setBusy(false); }
  };

  const addOne = (r) => { addRepeats([r], addToCart, isService); setDone((d) => ({ ...d, [rk(r)]: true })); setNote(`${r.name} added to the cart.`); };
  const addAll = () => {
    const todo = found.rows.filter((r) => !done[rk(r)]);
    const n = addRepeats(todo, addToCart, isService);
    setDone((d) => { const x = { ...d }; todo.forEach((r) => { x[rk(r)] = true; }); return x; });
    setNote(`${n} item${n === 1 ? '' : 's'} added to the cart.`);
  };
  const left = found ? found.rows.filter((r) => !done[rk(r)]).length : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-3" data-testid="repeat-lookup">
      <div className="rounded-xl border-2 p-3" style={{ borderColor: primary + '55', background: '#fff' }}>
        <p className="text-sm font-semibold mb-2" style={{ color: '#191C1E' }}>Returning customer? Find what they got before</p>
        <form onSubmit={look} className="flex gap-2">
          <input value={mobile} onChange={(e) => setMobile(e.target.value.replace(/[^\d+ ]/g, ''))} inputMode="numeric" placeholder="Customer mobile number" aria-label="Customer mobile number"
            data-testid="repeat-mobile" className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          <button disabled={busy || mobile.replace(/\D/g, '').length < 10} data-testid="repeat-find" className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50" style={{ background: primary }}>{busy ? 'Finding…' : 'Find'}</button>
        </form>
        {err && <p className="text-sm text-red-600 mt-2" data-testid="repeat-error">{err}</p>}
        {found && found.empty && <p className="text-sm mt-2" data-testid="repeat-none" style={{ color: '#556067' }}>No earlier orders found for this number{`.`}</p>}
        {found && !found.empty && (
          <div className="mt-3" data-testid="repeat-results">
            <p className="text-xs mb-2" style={{ color: '#556067' }}>{found.name ? `${found.name}. ` : ''}Customer name and mobile still go in the order form below.</p>
            <div className="space-y-2">
              {found.rows.map((r) => (
                <div key={rk(r)} className="flex items-center justify-between gap-2 border rounded-lg px-3 py-2" data-testid="repeat-row">
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium truncate">{r.name}</span>
                    <span className="block text-xs truncate" style={{ color: '#556067' }}>{isService ? (r.preferredStaff ? `with ${r.preferredStaff}` : '') : `Last time: ${r.quantity}`}</span>
                  </span>
                  <button type="button" disabled={!!done[rk(r)]} onClick={() => addOne(r)} className="px-3 py-1 text-xs font-semibold rounded-lg border-2 bg-transparent flex-shrink-0 disabled:opacity-60" style={{ borderColor: primary, color: primary }}>{done[rk(r)] ? 'Added' : noun}</button>
                </div>
              ))}
            </div>
            {left > 1 && <button type="button" onClick={addAll} data-testid="repeat-all" className="mt-2 px-3 py-1.5 text-xs font-semibold rounded-lg text-white" style={{ background: primary }}>{noun}: add all {left}</button>}
            {found.skipped.length > 0 && <p className="text-xs mt-2" data-testid="repeat-skipped" style={{ color: '#9a3412' }}>Can't be repeated because the store changed or removed it: {found.skipped.join(', ')}.</p>}
            {note && <p className="text-xs mt-2" data-testid="repeat-lookup-note" style={{ color: '#556067' }}>{note}{onGoToCart && <> <button type="button" data-testid="repeat-lookup-gocart" onClick={onGoToCart} className="font-semibold underline bg-transparent border-0 p-0">Go to cart</button></>}</p>}
          </div>
        )}
      </div>
    </div>
  );
};
export default RepeatLookup;
