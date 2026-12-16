// Rent form that lives inside the product detail view (same layout as Buy): rates, dates, quantity, note, price.
// The parent owns the Buy | Rent buttons at the bottom and calls ref.submit() when Rent is pressed.
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { durationText, returnBy } from './duration';
import { rentalApi } from './rentalApi';
import RentDetails from './RentDetails';
import AvailabilityCalendar from './AvailabilityCalendar';
import { handoverNotes } from './handover';
import { useStockInfo, rentNote } from './stockInfo';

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

const RentalPanel = forwardRef(function RentalPanel({ product, ctx, variantLabel = '', variantKey = '', primaryColor = '#006d2f', fontColor, bodyColor, onStatus }, ref) {
  const stockInfo = useStockInfo();
  const stockNote = rentNote(stockInfo, product.id, variantKey);
  const w0 = useMemo(defaultWindow, []);
  const [sd, setSd] = useState(w0.sd); const [st, setSt] = useState(w0.st);
  const [ed, setEd] = useState(w0.ed); const [et, setEt] = useState(w0.et);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [quote, setQuote] = useState(null);
  const [err, setErr] = useState('');
  const seq = useRef(0);

  const start = toIso(sd, st), end = toIso(ed, et);
  const loggedIn = !!ctx.customerToken;
  
  useEffect(() => {
    setErr('');
    if (!start || !end) { setQuote(null); return; }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const q = await rentalApi.quote(ctx.storeId, ctx.customerToken, { productId: product.id, start, end, quantity: qty, variantKey });
        if (my === seq.current) { setQuote(q); setErr(''); }
      } catch (e) { if (my === seq.current) { setQuote(null); setErr(e.message); } }
    }, 350);
    return () => clearTimeout(t);
  }, [start, end, qty, loggedIn, variantKey]);

  // Move the booking to the next free time, keeping its length.
  const istParts = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return { d: `${p.year}-${p.month}-${p.day}`, t: `${p.hour}:${p.minute}` }; };
  const useNext = (iso) => {
    const len = new Date(end).getTime() - new Date(start).getTime(); const a = istParts(new Date(iso).getTime()); const b = istParts(new Date(iso).getTime() + len);
    setSd(a.d); setSt(a.t); setEd(b.d); setEt(b.t);
  };
  const startMs = start ? new Date(start).getTime() : 0, endMs = end ? new Date(end).getTime() : 0;
  const datesOk = startMs && endMs && endMs > startMs && startMs > Date.now() - 60000;
  const minH = Number(product.rental && product.rental.minHours) || 0;
  const tooShort = !!(datesOk && minH > 1 && (endMs - startMs) < minH * 3600000);
  const blocked = (quote && !quote.available) || tooShort || !!err;
  const canAdd = !!datesOk && !blocked;
  useEffect(() => { onStatus && onStatus({ canSend: canAdd, busy: false, done: false, loggedIn }); }, [canAdd, loggedIn]);
  useImperativeHandle(ref, () => ({
    // Adds this rental to the rental cart. No login needed here: login happens when the request is sent from the cart.
    submit: () => {
      if (!canAdd) { setErr(!datesOk ? 'Pick an end time after the start time, in the future.' : tooShort ? `Minimum rental is ${minH} hours. Pick a later end time.` : err); return 'invalid'; }
      ctx.cart && ctx.cart.add({
        id: `${product.id}-${Date.now()}`, productId: product.id, name: product.name, variantLabel, variantKey, gstPercent: (product.gstRate !== null && product.gstRate !== undefined && product.gstRate !== '' && ctx.gstEnabled) ? Number(product.gstRate) : null, rates: (product.rental && product.rental.rates) || {}, deposit: quote && quote.depositAmount != null ? Number(quote.depositAmount) / (Number(qty) || 1) : (Number(product.rental && product.rental.deposit) || 0), start, end, quantity: qty, note: note.slice(0, 500),
      });
      return 'added';
    },
  }));

  const showDay = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const field = 'w-full border border-gray-300 rounded-lg px-2 py-2 text-sm bg-white';
  return (
    <div data-testid="rent-panel">
      <RentDetails product={product} color={primaryColor} fontColor={fontColor} bodyColor={bodyColor} compact />
      {stockNote && <p className="text-sm font-semibold mt-2" data-testid="rent-stock-note" style={{ color: stockNote.tone === 'bad' ? '#b91c1c' : '#b45309' }}>{stockNote.text}</p>}
      <div className="mt-3" />
      <AvailabilityCalendar storeId={ctx.storeId} productId={product.id} variantKey={variantKey} quantity={qty} startDate={sd} endDate={ed} color={primaryColor}
        onPick={({ start: a, end: b }) => { setSd(a); setEd(b); }} />
      <div className="grid grid-cols-2 gap-2 mb-3">
        <div>
          <label className="text-xs text-gray-500">Start</label>
          <div className="text-sm font-semibold mb-1" data-testid="rent-start-day">{showDay(sd)}</div>
          <input type="time" aria-label="Start time" className={field} value={st} onChange={(e) => setSt(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-gray-500">End</label>
          <div className="text-sm font-semibold mb-1" data-testid="rent-end-day">{showDay(ed)}</div>
          <input type="time" aria-label="End time" className={field} value={et} onChange={(e) => setEt(e.target.value)} />
        </div>
        <p className="col-span-2 text-xs text-gray-500">Tap the start day and then the end day on the calendar. Set the times here.</p>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <label className="text-xs text-gray-500">Quantity</label>
        <button type="button" onClick={() => setQty(q => Math.max(1, q - 1))} className="w-7 h-7 rounded-full border border-gray-300">−</button>
        <span className="w-6 text-center text-sm">{qty}</span>
        <button type="button" onClick={() => setQty(q => Math.min(20, q + 1))} className="w-7 h-7 rounded-full border border-gray-300">+</button>
        <span className="text-[11px] text-gray-400 ml-auto">Times are India time</span>
      </div>
      {(err || tooShort) && <p className="text-sm text-red-600 mb-2" data-testid="rent-panel-error">{err || `Minimum rental is ${minH} hours. Pick a later end time.`}</p>}
      {quote && (
        <div className="rounded-xl border border-gray-200 p-3 mb-3 text-sm" data-testid="rent-quote">
          <p className="font-medium text-gray-800 mb-1" data-testid="rent-duration">{durationText(quote.hours)} · return by {returnBy(quote.end)}</p>
          <p className="text-xs text-gray-500 mb-1">{quote.breakdownText}</p>
          {quote.pricingNote && <p className="text-xs text-gray-500 mb-2" data-testid="pricing-note">{quote.pricingNote}</p>}
          <div className="flex justify-between"><span>Rent{Number(quote.gstAmount) > 0 ? ' (excl. GST)' : ''}</span><span>{money(quote.rentalAmount)}</span></div>
          {quote.depositAmount > 0 && <div className="flex justify-between"><span>Security deposit (refundable)</span><span>{money(quote.depositAmount)}</span></div>}
          <div className="flex justify-between font-semibold border-t mt-2 pt-2"><span>Pay at return{Number(quote.gstAmount) > 0 ? `: ${money(quote.rentalAmount)} + ${money(quote.gstAmount)} GST` : ''}</span><span>{money(quote.rentTotal != null ? quote.rentTotal : quote.rentalAmount)}</span></div>
          {!quote.available && (quote.unavailableReason === 'NO_UNITS'
            ? <p className="text-sm text-red-600 mt-2" data-testid="rent-unavailable">This option is not available to rent right now.</p>
            : <div className="mt-2" data-testid="rent-unavailable">
                <p className="text-sm text-red-600">Not available for these dates.</p>
                {quote.nextAvailable && <button type="button" className="text-sm underline mt-1" style={{ color: primaryColor }} data-testid="use-next" onClick={() => useNext(quote.nextAvailable)}>Next available: {new Date(quote.nextAvailable).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. Use this time</button>}
              </div>)}
        </div>
      )}
      <textarea rows={2} className={field + ' mb-3'} placeholder="Note for the store (optional)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      <div className="text-[11px] text-gray-500 mb-1 space-y-1" data-testid="handover-notes">
        {handoverNotes(ctx.settings).map((t, i) => <p key={i}>{t}</p>)}
      </div>
      {!loggedIn && <p className="text-[11px] text-gray-400 mt-1">You can add this to your cart without logging in. You will log in when you send the request.</p>}
    </div>
  );
});
export default RentalPanel;
