// Rent form that lives inside the product detail view (same layout as Buy): rates, dates, quantity, note, price.
// The parent owns the Buy | Rent buttons at the bottom and calls ref.submit() when Rent is pressed.
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { rentalApi } from './rentalApi';
import RentDetails from './RentDetails';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d) => `${pad(d.getHours())}:00`;
const defaultWindow = () => {
  const a = new Date(); a.setMinutes(0, 0, 0); a.setHours(a.getHours() + 1);
  const b = new Date(a.getTime() + 8 * 3600 * 1000);
  return { sd: ymd(a), st: hm(a), ed: ymd(b), et: hm(b) };
};
const toIso = (date, time) => (date && time ? `${date}T${time}:00+05:30` : null);
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const fmt = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const RentalPanel = forwardRef(function RentalPanel({ product, ctx, variantLabel = '', primaryColor = '#006d2f', fontColor, bodyColor, onStatus }, ref) {
  const w0 = useMemo(defaultWindow, []);
  const [sd, setSd] = useState(w0.sd); const [st, setSt] = useState(w0.st);
  const [ed, setEd] = useState(w0.ed); const [et, setEt] = useState(w0.et);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);
  const [quote, setQuote] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const seq = useRef(0);

  const start = toIso(sd, st), end = toIso(ed, et);
  const terms = ctx.settings && ctx.settings.terms;
  const loggedIn = !!ctx.customerToken;
  const canSend = loggedIn && !!quote && quote.available && (!terms || agree) && !busy && !done;

  useEffect(() => {
    setErr('');
    if (!loggedIn || !start || !end) { setQuote(null); return; }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const q = await rentalApi.quote(ctx.storeId, ctx.customerToken, { productId: product.id, start, end, quantity: qty });
        if (my === seq.current) { setQuote(q); setErr(''); }
      } catch (e) { if (my === seq.current) { setQuote(null); setErr(e.message); } }
    }, 350);
    return () => clearTimeout(t);
  }, [start, end, qty, loggedIn]);

  const send = async () => {
    setBusy(true); setErr('');
    try {
      const r = await rentalApi.create(ctx.storeId, ctx.customerToken, { productId: product.id, start, end, quantity: qty, note, variantLabel });
      setDone(r);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  useEffect(() => { onStatus && onStatus({ canSend, busy, done: !!done, loggedIn }); }, [canSend, busy, done, loggedIn]);
  useImperativeHandle(ref, () => ({
    submit: () => { if (!loggedIn) { ctx.requireLogin && ctx.requireLogin(); return 'login'; } if (canSend) send(); return 'send'; },
  }));

  const field = 'w-full border border-gray-300 rounded-lg px-2 py-2 text-sm bg-white';
  if (done) {
    return (
      <div data-testid="rent-done" className="mt-3 rounded-xl p-4" style={{ background: `${primaryColor}12` }}>
        <p className="font-semibold mb-1">Request sent</p>
        <p className="text-sm text-gray-700">Booking {done.booking_no}. The store will confirm shortly. Nothing is charged until they confirm.</p>
        <p className="text-sm text-gray-600 mt-2">{fmt(done.requested_start)} to {fmt(done.requested_end)}</p>
      </div>
    );
  }
  return (
    <div data-testid="rent-panel">
      <RentDetails product={product} color={primaryColor} fontColor={fontColor} bodyColor={bodyColor} compact />
      <div className="grid grid-cols-2 gap-2 mt-3 mb-3">
        <div><label className="text-xs text-gray-500">Start date</label><input type="date" className={field} value={sd} min={ymd(new Date())} onChange={(e) => { setSd(e.target.value); if (e.target.value > ed) setEd(e.target.value); }} /></div>
        <div><label className="text-xs text-gray-500">Start time</label><input type="time" className={field} value={st} onChange={(e) => setSt(e.target.value)} /></div>
        <div><label className="text-xs text-gray-500">End date</label><input type="date" className={field} value={ed} min={sd} onChange={(e) => setEd(e.target.value)} /></div>
        <div><label className="text-xs text-gray-500">End time</label><input type="time" className={field} value={et} onChange={(e) => setEt(e.target.value)} /></div>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <label className="text-xs text-gray-500">Quantity</label>
        <button type="button" onClick={() => setQty(q => Math.max(1, q - 1))} className="w-7 h-7 rounded-full border border-gray-300">−</button>
        <span className="w-6 text-center text-sm">{qty}</span>
        <button type="button" onClick={() => setQty(q => Math.min(20, q + 1))} className="w-7 h-7 rounded-full border border-gray-300">+</button>
        <span className="text-[11px] text-gray-400 ml-auto">Times are India time</span>
      </div>
      {loggedIn && err && <p className="text-sm text-red-600 mb-2">{err}</p>}
      {quote && (
        <div className="rounded-xl border border-gray-200 p-3 mb-3 text-sm">
          <p className="text-gray-600 mb-2">{quote.breakdownText}</p>
          <div className="flex justify-between"><span>Rental</span><span>{money(quote.rentalAmount)}</span></div>
          {quote.depositAmount > 0 && <div className="flex justify-between"><span>Security deposit (refundable)</span><span>{money(quote.depositAmount)}</span></div>}
          {quote.advanceAmount > 0 && <div className="flex justify-between text-gray-500"><span>Advance included in rental</span><span>{money(quote.advanceAmount)}</span></div>}
          <div className="flex justify-between font-semibold border-t mt-2 pt-2"><span>Due when confirmed</span><span>{money(quote.totalDueAtBooking)}</span></div>
          {quote.lateFeePerDay > 0 && <p className="text-xs text-gray-500 mt-2">Late return: {money(quote.lateFeePerDay)} per day after {quote.graceHours} hours.</p>}
          {!quote.available && <p className="text-sm text-red-600 mt-2">Not available for these dates. Try different dates.</p>}
        </div>
      )}
      <textarea rows={2} className={field + ' mb-3'} placeholder="Note for the store (optional)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      {terms ? (
        <label className="flex items-start gap-2 text-xs text-gray-600 mb-3">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
          <span>I accept the rental terms: <span className="text-gray-500">{terms}</span></span>
        </label>
      ) : null}
      <p className="text-[11px] text-gray-400 mb-1">The store confirms your request. You pay only after they confirm.</p>
    </div>
  );
});
export default RentalPanel;
