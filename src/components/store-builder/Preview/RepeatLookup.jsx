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
  const [people, setPeople] = useState(null); // name-search matches to pick from
  const [note, setNote] = useState('');
  const [done, setDone] = useState({}); // rows already put in the cart, so "add all" never doubles them
  const rk = (r) => r.product.id + '|' + r.variationId + '|' + r.sizeId;
  const primary = colors.primary || '#006d2f';
  const noun = isService ? 'Book again' : 'Buy again';

  const digits = mobile.replace(/\D/g, '');
  const isNumber = digits.length >= 10 && !/[A-Za-z]/.test(mobile);
  const canFind = isNumber || (mobile.trim().length >= 2 && /[A-Za-z]/.test(mobile));

  const call = async (qs) => {
    const r = await fetch(`${API_BASE_URL}/api/store/${storeId}/staff-orders/customer-history?${qs}`, { headers: { Authorization: `Bearer ${staffToken}` } });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { setErr('Your staff session ended. Sign in again at /staff.'); return null; }
    if (!r.ok || !d.success) { setErr(d.error || 'Could not look up this customer'); return null; }
    return d.data || {};
  };
  const showHistory = (data) => {
    const rows = (data && data.items) || [];
    const res = resolveRepeat(rows, categories);
    setFound({ name: data && data.name, rows: res.ok, skipped: res.skipped, empty: rows.length === 0 });
  };
  const pick = async (c) => {
    setErr(''); setNote(''); setDone({}); setBusy(true);
    try {
      const data = await call(`name=${encodeURIComponent(c.name)}&tail=${encodeURIComponent(c.tail || '')}`);
      if (data) { setPeople(null); showHistory({ ...data, name: c.name }); }
    } catch (x) { setErr('Network error. Try again.'); } finally { setBusy(false); }
  };
  const look = async (e) => {
    if (e) e.preventDefault();
    setErr(''); setNote(''); setFound(null); setPeople(null); setDone({});
    setBusy(true);
    try {
      if (isNumber) {
        const data = await call(`mobile=${encodeURIComponent(mobile.trim())}`);
        if (data) showHistory(data);
      } else {
        const data = await call(`q=${encodeURIComponent(mobile.trim())}`);
        if (!data) return;
        const list = data.customers || [];
        if (list.length === 1) { setBusy(false); await pick(list[0]); return; }
        setPeople(list);
      }
    } catch (x) { setErr('Network error. Try again.'); }
    finally { setBusy(false); }
  };

  // The cart's Customer box picks this up, so staff don't type the name again.
  const rememberCustomer = () => {
    try {
      const m = isNumber ? digits.slice(-10) : '';
      if ((found && found.name) || m) sessionStorage.setItem('ae_counter_prefill', JSON.stringify({ name: (found && found.name) || '', mobile: m }));
    } catch (x) { /* ignore */ }
  };
  const addOne = (r) => { rememberCustomer(); addRepeats([r], addToCart, isService); setDone((d) => ({ ...d, [rk(r)]: true })); setNote(`${r.name} added to the cart.`); };
  const addAll = () => {
    rememberCustomer();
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
          <input value={mobile} onChange={(e) => setMobile(e.target.value.replace(/[^A-Za-z0-9+ .'-]/g, ''))} placeholder="Customer name or mobile number" aria-label="Customer name or mobile number"
            data-testid="repeat-mobile" className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          <button disabled={busy || !canFind} data-testid="repeat-find" className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50" style={{ background: primary }}>{busy ? 'Finding…' : 'Find'}</button>
        </form>
        {err && <p className="text-sm text-red-600 mt-2" data-testid="repeat-error">{err}</p>}
        {people && people.length === 0 && <p className="text-sm mt-2" data-testid="repeat-none" style={{ color: '#556067' }}>No customer with that name yet. Orders placed before names were required have none.</p>}
        {people && people.length > 1 && (
          <div className="mt-3 space-y-2" data-testid="repeat-people">
            <p className="text-xs" style={{ color: '#556067' }}>Which one?</p>
            {people.map((c) => (
              <button key={c.name + '|' + c.tail} type="button" onClick={() => pick(c)} data-testid="repeat-person" className="w-full flex items-center justify-between gap-2 border rounded-lg px-3 py-2 text-left bg-transparent">
                <span className="text-sm font-medium truncate">{c.name}</span>
                <span className="text-xs flex-shrink-0" style={{ color: '#556067' }}>{c.tail ? `mobile ends ${c.tail}` : 'no mobile'} · {c.orders} order{c.orders === 1 ? '' : 's'}{c.lastOn ? ` · last ${new Date(c.lastOn).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}` : ''}</span>
              </button>
            ))}
          </div>
        )}
        {found && found.empty && <p className="text-sm mt-2" data-testid="repeat-none" style={{ color: '#556067' }}>No earlier orders found for this customer.</p>}
        {found && !found.empty && (
          <div className="mt-3" data-testid="repeat-results">
            <p className="text-xs mb-2" style={{ color: '#556067' }}>{found.name ? `${found.name}. Name is filled in on the cart for you.` : 'No name saved on these orders. Type it in the Customer box on the cart.'}</p>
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
