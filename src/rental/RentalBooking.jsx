// Booking window for one product: pick start and end (date + time), see the price build up, send the request.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { durationText, returnBy } from './duration';
import ReactDOM from 'react-dom';
import { rentalApi } from './rentalApi';
import RentDetails from './RentDetails';

const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// India Standard Time for version 1, whatever the phone's own zone is.
const toIso = (date, time) => (date && time ? `${date}T${time}:00+05:30` : null);
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const fmt = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d) => `${pad(d.getHours())}:00`;
// Default window: starts at the next full hour, ends 8 hours later.
const defaultWindow = () => {
  const a = new Date(); a.setMinutes(0, 0, 0); a.setHours(a.getHours() + 1);
  const b = new Date(a.getTime() + 8 * 3600 * 1000);
  return { sd: ymd(a), st: hm(a), ed: ymd(b), et: hm(b) };
};
const imgUrl = (i) => (typeof i === 'string' ? i : i && (i.url || i.preview || i.src)) || '';

export default function RentalBooking({ product, ctx, primaryColor = '#006d2f', initialVariationId, initialSizeId, onBuy, onClose }) {
  const w0 = useMemo(defaultWindow, []);
  const [sd, setSd] = useState(w0.sd); const [st, setSt] = useState(w0.st);
  const [ed, setEd] = useState(w0.ed); const [et, setEt] = useState(w0.et);
  const variations = product.variations || [];
  const [varId, setVarId] = useState(initialVariationId || (variations[0] && variations[0].id));
  const variation = variations.find(v => v.id === varId) || variations[0];
  const sizes = (variation && variation.sizes) || [];
  const [sizeId, setSizeId] = useState(initialSizeId || (sizes[0] && sizes[0].id));
  const size = sizes.find(z => z.id === sizeId) || sizes[0];
  const sizeText = (z) => (z.label || `${z.size || ''}${z.unit ? ' ' + z.unit : ''}`).trim();
  const variantLabel = [variation && variation.name, size && sizeText(size)].filter(Boolean).join(', ');
  const pickVariation = (v) => { setVarId(v.id); setSizeId(v.sizes && v.sizes[0] && v.sizes[0].id); };
  const heroImg = imgUrl((variation && variation.image) || (product.images || [])[0]);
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

  // Price follows the dates. The server does the maths; this only shows its answer.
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

  const canSend = loggedIn && quote && quote.available && (!terms || agree) && !busy;

  const send = async () => {
    setBusy(true); setErr('');
    try {
      const r = await rentalApi.create(ctx.storeId, ctx.customerToken, { productId: product.id, start, end, quantity: qty, note, variantLabel });
      setDone(r);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const field = 'w-full border border-gray-300 rounded-lg px-2 py-2 text-sm bg-white';
  const body = (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', borderRadius: 16, padding: 16, boxShadow: '0 10px 40px rgba(0,0,0,0.25)' }}>
        {onBuy && !done && (
          <div className="flex rounded-lg overflow-hidden border-2 mb-3" data-testid="sheet-buy-rent" style={{ borderColor: primaryColor }}>
            <button type="button" data-testid="sheet-buy" onClick={() => onBuy(varId, sizeId)} className="flex-1 py-2 text-sm font-semibold" style={{ color: primaryColor, background: '#fff' }}>Buy</button>
            <button type="button" data-testid="sheet-rent" className="flex-1 py-2 text-sm font-semibold" style={{ background: primaryColor, color: '#fff' }}>Rent</button>
          </div>
        )}
        <div className="flex items-start justify-between mb-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-gray-500">Rent</p>
            <h3 className="font-semibold text-base">{product.name}</h3>
            {variantLabel && <p data-testid="booking-variant" className="text-xs text-gray-600">{variantLabel}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="text-2xl leading-none text-gray-500 px-2">×</button>
        </div>

        {!done && (
          <div className="mb-3" data-testid="booking-product">
            {heroImg
              ? <img src={heroImg} alt={product.name} className="w-full h-40 object-cover rounded-xl mb-2" />
              : <div data-testid="booking-noimg" className="w-full h-28 rounded-xl mb-2 flex items-center justify-center bg-gray-100 text-gray-400 text-xs">No photo</div>}
            {product.description && product.description !== 'No description available' && <p className="text-sm text-gray-600 mb-2">{product.description}</p>}
            {variations.length > 0 && variations.some(v => v.name) && (
              <div className="mb-2"><p className="text-xs text-gray-500 mb-1">Variant</p>
                <div className="flex flex-wrap gap-2">{variations.map(v => (
                  <button key={v.id} type="button" data-testid="rent-variant" onClick={() => pickVariation(v)} className="px-3 py-1.5 rounded-full text-sm border"
                    style={v.id === (variation && variation.id) ? { background: primaryColor, color: '#fff', borderColor: primaryColor } : { borderColor: '#d1d5db' }}>{v.name}</button>))}</div></div>
            )}
            {sizes.filter(z => sizeText(z)).length > 0 && (
              <div className="mb-2"><p className="text-xs text-gray-500 mb-1">Size</p>
                <div className="flex flex-wrap gap-2">{sizes.filter(z => sizeText(z)).map(z => (
                  <button key={z.id} type="button" data-testid="rent-size" onClick={() => setSizeId(z.id)} className="px-3 py-1.5 rounded-full text-sm border"
                    style={z.id === (size && size.id) ? { background: primaryColor, color: '#fff', borderColor: primaryColor } : { borderColor: '#d1d5db' }}>{sizeText(z)}</button>))}</div></div>
            )}
          </div>
        )}

        {done ? (
          <div>
            <div className="rounded-xl p-4 mb-3" style={{ background: `${primaryColor}12` }}>
              <p className="font-semibold mb-1">Request sent</p>
              <p className="text-sm text-gray-700">Booking {done.booking_no}. The store will confirm shortly. Nothing is charged until they confirm.</p>
            </div>
            <p className="text-sm text-gray-600 mb-3">{fmt(done.requested_start)} to {fmt(done.requested_end)}</p>
            <button onClick={onClose} className="w-full py-2.5 rounded-lg font-semibold text-white" style={{ background: primaryColor }}>Done</button>
          </div>
        ) : (
          <>
            <div className="mb-3"><RentDetails product={product} compact color={primaryColor} fontColor="#191c1e" bodyColor="#556067" /></div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div><label className="text-xs text-gray-500">Start date</label><input type="date" className={field} value={sd} min={today()} onChange={(e) => { setSd(e.target.value); if (e.target.value > ed) setEd(e.target.value); }} /></div>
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
                <p className="font-medium text-gray-800 mb-1" data-testid="rent-duration">{durationText(quote.hours)} · return by {returnBy(quote.end)}</p>
                <p className="text-xs text-gray-500 mb-1">{quote.breakdownText}</p>
                {quote.pricingNote && <p className="text-xs text-gray-500 mb-2" data-testid="pricing-note">{quote.pricingNote}</p>}
                <div className="flex justify-between"><span>Rental</span><span>{money(quote.rentalAmount)}</span></div>
                {quote.depositAmount > 0 && <div className="flex justify-between"><span>Security deposit (refundable)</span><span>{money(quote.depositAmount)}</span></div>}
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

            {loggedIn ? (
              <button disabled={!canSend} onClick={send} className="w-full py-2.5 rounded-lg font-semibold text-white disabled:opacity-50" style={{ background: primaryColor }}>
                {busy ? 'Sending…' : 'Send rental request'}
              </button>
            ) : (
              <button data-testid="booking-login" onClick={() => { onClose(); ctx.requireLogin && ctx.requireLogin(); }} className="w-full py-2.5 rounded-lg font-semibold text-white" style={{ background: primaryColor }}>
                Log in to get the price and send request
              </button>
            )}
            <p className="text-[11px] text-gray-400 mt-2 text-center">The store confirms your request. You pay only after they confirm.</p>
          </>
        )}
      </div>
    </div>
  );
  return ReactDOM.createPortal(body, document.body);
}
