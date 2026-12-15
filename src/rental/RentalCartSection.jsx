// Rental items in the cart tab. Login is asked here, when the customer sends the request.
import React, { useEffect, useMemo, useState } from 'react';
import { rentalApi } from './rentalApi';
import { handoverNotes } from './handover';

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const fmt = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Line({ line, ctx, onRemove, onQuote }) {
  const [q, setQ] = useState(null); const [err, setErr] = useState('');
  const loggedIn = !!ctx.customerToken;
  useEffect(() => {
    if (!loggedIn) { setQ(null); onQuote(line.id, null); return; }
    let live = true;
    rentalApi.quote(ctx.storeId, ctx.customerToken, { productId: line.productId, start: line.start, end: line.end, quantity: line.quantity })
      .then(r => { if (live) { setQ(r); setErr(''); onQuote(line.id, r); } })
      .catch(e => { if (live) { setQ(null); setErr(e.message); onQuote(line.id, null); } });
    return () => { live = false; };
  }, [loggedIn, line.start, line.end, line.quantity]);
  return (
    <div className="border border-gray-200 rounded-xl p-3 mb-2" data-testid="rent-line">
      <div className="flex justify-between gap-2">
        <div>
          <p className="font-semibold text-sm">{line.name}{line.variantLabel ? ` (${line.variantLabel})` : ''}</p>
          <p className="text-xs text-gray-600">{fmt(line.start)} to {fmt(line.end)} · Qty {line.quantity}</p>
        </div>
        <button onClick={() => onRemove(line.id)} className="text-xs text-red-600" data-testid="rent-line-remove">Remove</button>
      </div>
      {!loggedIn && <p className="text-xs text-gray-500 mt-1">Price is shown after you log in.</p>}
      {err && <p className="text-xs text-red-600 mt-1">{err}</p>}
      {q && (
        <div className="text-sm mt-2">
          <div className="flex justify-between"><span>Rental{q.advanceAmount > 0 ? ` (advance ${money(q.advanceAmount)})` : ''}</span><span>{money(q.rentalAmount)}</span></div>
          {q.depositAmount > 0 && <div className="flex justify-between"><span>Security deposit (refundable)</span><span>{money(q.depositAmount)}</span></div>}
          {!q.available && <p className="text-xs text-red-600 mt-1">{q.unavailableReason === 'NO_UNITS' ? 'Not available to rent yet.' : 'Not available for these dates.'}</p>}
        </div>
      )}
    </div>
  );
}

export default function RentalCartSection({ ctx, primaryColor = '#006d2f' }) {
  const lines = ctx.cart.lines;
  const [quotes, setQuotes] = useState({});
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState([]);
  const [msg, setMsg] = useState('');
  const terms = ctx.settings && ctx.settings.terms;
  const loggedIn = !!ctx.customerToken;
  const onQuote = (id, q) => setQuotes(prev => (prev[id] === q ? prev : { ...prev, [id]: q }));
  const due = useMemo(() => lines.reduce((t, l) => t + (quotes[l.id] ? Number(quotes[l.id].totalDueAtBooking || 0) : 0), 0), [lines, quotes]);
  if (!lines.length && !sent.length) return null;

  const send = async () => {
    if (!loggedIn) { ctx.requireLogin && ctx.requireLogin(); return; }
    setBusy(true); setMsg('');
    const done = [];
    for (const l of [...lines]) {
      try {
        const r = await rentalApi.create(ctx.storeId, ctx.customerToken, { productId: l.productId, start: l.start, end: l.end, quantity: l.quantity, note: l.note, variantLabel: l.variantLabel });
        done.push(r); ctx.cart.remove(l.id);
      } catch (e) { setMsg(`${l.name}: ${e.message}`); }
    }
    if (done.length) setSent(prev => [...prev, ...done]);
    setBusy(false);
  };

  return (
    <div className="px-4 pt-4" data-testid="rent-cart">
      {sent.length > 0 && (
        <div className="rounded-xl p-3 mb-3" style={{ background: `${primaryColor}12` }} data-testid="rent-cart-sent">
          <p className="font-semibold text-sm mb-1">Rental request sent</p>
          {sent.map(r => <p key={r.id} className="text-sm text-gray-700">Booking {r.booking_no}, {fmt(r.requested_start)} to {fmt(r.requested_end)}</p>)}
          <p className="text-xs text-gray-600 mt-1">The store will confirm shortly. Nothing is charged until they confirm. Track it under Orders.</p>
        </div>
      )}
      {lines.length > 0 && (<>
        <h3 className="font-semibold text-base mb-2">Rental items</h3>
        {lines.map(l => <Line key={l.id} line={l} ctx={ctx} onRemove={ctx.cart.remove} onQuote={onQuote} />)}
        {due > 0 && <div className="flex justify-between font-semibold text-sm mb-2"><span>Due when the store confirms</span><span>{money(due)}</span></div>}
        <div className="text-[11px] text-gray-500 mb-2 space-y-1">{handoverNotes(ctx.settings).map((t, i) => <p key={i}>{t}</p>)}</div>
        {terms ? (
          <label className="flex items-start gap-2 text-xs text-gray-600 mb-2">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" data-testid="rent-cart-terms" />
            <span>I accept the rental terms: <span className="text-gray-500">{terms}</span></span>
          </label>) : null}
        {msg && <p className="text-sm text-red-600 mb-2">{msg}</p>}
        <button data-testid="rent-cart-send" disabled={busy || (loggedIn && terms && !agree)} onClick={send}
          className="w-full py-2.5 rounded-lg font-semibold text-white disabled:opacity-50" style={{ background: primaryColor }}>
          {busy ? 'Sending…' : loggedIn ? 'Send rental request' : 'Log in to send rental request'}
        </button>
        <p className="text-[11px] text-gray-400 mt-1 mb-2">The store confirms your request. You pay only after they confirm.</p>
      </>)}
    </div>
  );
}
