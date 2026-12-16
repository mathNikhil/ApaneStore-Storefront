// Rental items in the cart tab, plus the plain-words deposit and late-fee box.
// Used on its own when the cart has only rentals, and inside the normal cart when it has both.
import React, { useEffect } from 'react';
import { rentalApi } from './rentalApi';
import { handoverNotes } from './handover';
import { effectiveLine } from './estimate';

export const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const fmt = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Line({ line, ctx, quote, onQuote, st }) {
  const loggedIn = !!ctx.customerToken;
  useEffect(() => {
    let live = true;
    rentalApi.quote(ctx.storeId, ctx.customerToken, { productId: line.productId, start: line.start, end: line.end, quantity: line.quantity, variantKey: line.variantKey || '' })
      .then(r => { if (live) onQuote(line.id, r); }).catch((err) => { if (live) onQuote(line.id, { available: false, unavailableReason: 'ERROR', error: err.message }); });
    return () => { live = false; };
  }, [loggedIn, line.start, line.end, line.quantity, line.variantKey]);
  const e = effectiveLine(line, quote, ctx.settings);
  return (
    <div className="rounded-lg border p-4" data-testid="rent-line" style={st.card}>
      <div className="flex justify-between gap-2">
        <div>
          <h4 className="font-semibold text-sm" style={st.head}>{line.name}{line.variantLabel ? ` (${line.variantLabel})` : ''}</h4>
          <p className="text-xs" style={st.body}>{fmt(line.start)} to {fmt(line.end)} · Qty {line.quantity}</p>
          {e.text && <p className="text-xs" style={st.body}>{e.text}</p>}
          {line.merged && <p className="text-xs" style={st.body} data-testid="rent-merged">Your bookings of this item were combined into one, with one deposit.</p>}
        </div>
        <button onClick={() => ctx.cart.remove(line.id)} className="text-xs self-start" style={{ color: '#ba1a1a', ...st.font }} data-testid="rent-line-remove">Remove</button>
      </div>
      <div className="text-sm mt-2 space-y-1" style={st.body}>
        <div className="flex justify-between"><span>Rent{e.gst > 0 ? ' (excl. GST)' : ''}</span><span>{money(e.rental)}</span></div>
        {e.deposit > 0 && <div className="flex justify-between"><span>Security deposit (refundable)</span><span>{money(e.deposit)}</span></div>}
      </div>
      {quote && quote.available === false && <p className="text-xs text-red-600 mt-1" data-testid="rent-line-problem">{quote.unavailableReason === 'NO_UNITS' ? 'This option is not available to rent right now.' : quote.unavailableReason === 'ERROR' ? `${quote.error || 'These dates are not valid any more.'} Remove this item and pick new dates.` : 'Not available for these dates.'}</p>}
    </div>
  );
}

// Shared by the cart bill and the payment page. buyTotal is null for a rental-only cart.
// Grand total = what the customer is charged: buy cost + rent. The deposit is held money, shown on its own.
export function RentalBill({ totals, buyTotal = null, testId = 'combined-bill', style }) {
  const hasBuy = buyTotal != null;
  return (
    <div className="space-y-1 pt-2 text-sm border-t" data-testid={testId} style={style}>
      <div className="flex justify-between"><span>Rent</span><span>{money(totals.rental)}</span></div>
      {totals.gst > 0 && <div className="flex justify-between"><span>GST on rent{totals.gstPercent ? ` (${totals.gstPercent}%)` : ''}</span><span>{money(totals.gst)}</span></div>}
      <div className="flex justify-between font-semibold"><span>Rent cost</span><span>{money(totals.rentTotal)}</span></div>
      <div className="border-t pt-2 flex justify-between font-bold" data-testid="grand-total">
        <span>{hasBuy ? 'Grand total (buy + rent)' : 'Total rent'}</span><span>{money((hasBuy ? buyTotal : 0) + totals.rentTotal)}</span>
      </div>
      {totals.deposit > 0 && (
        <div className="flex justify-between pt-2" data-testid="pay-at-confirm"><span>Security deposit, refundable (pay at handover)</span><span>{money(totals.deposit)}</span></div>
      )}
    </div>
  );
}

// What the customer gets back, and what a late return costs.
export function RentalInfoBox({ totals, settings }) {
  const parts = [];
  if (totals.deposit > 0) parts.push(<p key="d"><b>Deposit {money(totals.deposit)}, refundable.</b> When you return the item, the store takes the rent ({money(totals.rentTotal)}) from it, plus any late fee or damage, and refunds the rest{totals.refund > 0 ? ` (${money(totals.refund)} if all goes well)` : ''}.{totals.extraAtReturn > 0 ? ` The rent is more than the deposit, so you pay the extra ${money(totals.extraAtReturn)} at return.` : ''}</p>);
  if (totals.lateFeePerDay > 0) parts.push(<p key="l"><b>Late fee {money(totals.lateFeePerDay)} per day.</b> {totals.graceHours > 0 ? `Hand the item back within ${totals.graceHours} hours after your rental ends and there is no late fee. After that, ` : 'After your rental ends, '}the fee is charged for every started day.</p>);
  if (!parts.length) return null;
  return <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700 space-y-1 mt-3" data-testid="rent-info-box">{parts}</div>;
}

export default function RentalCartSection({ ctx, brand = {}, primaryColor = '#006d2f', quotes, onQuote, agree, onAgree, totals, standalone, sent, message, busy, onSend }) {
  const lines = ctx.cart.lines;
  const terms = ctx.settings && ctx.settings.terms;
  const loggedIn = !!ctx.customerToken;
  const font = { fontFamily: (brand.fonts && brand.fonts.body) || 'Inter' };
  const c = brand.colors || {};
  const st = { font, head: { ...font, color: c.fontHeader }, body: { ...font, color: c.fontBody }, card: { ...font, backgroundColor: c.background || '#FFFFFF' } };
  primaryColor = c.primary || primaryColor;
  if (!lines.length && !(standalone && sent.length)) return null;
  return (
    <div className="mb-4 space-y-3" data-testid="rent-cart">
      {standalone && sent.length > 0 && (
        <div className="rounded-xl p-3 mb-3" style={{ background: `${primaryColor}12` }} data-testid="rent-cart-sent">
          <p className="font-semibold text-sm mb-1">Rental booked</p>
          {sent.map(r => <p key={r.id} className="text-sm text-gray-700">Booking {r.booking_no}, {fmt(r.requested_start)} to {fmt(r.requested_end)}</p>)}
          <p className="text-xs text-gray-600 mt-1">Your booking is confirmed. Pay the deposit when the store hands the item over. Track it under Orders.</p>
        </div>
      )}
      {lines.length > 0 && (<>
        <h3 className="font-semibold text-sm" style={st.head}>Rental items</h3>
        {lines.map(l => <Line key={l.id} line={l} ctx={ctx} quote={quotes[l.id]} onQuote={onQuote} st={st} />)}
        <div className="text-xs space-y-1" style={st.body}>{handoverNotes(ctx.settings).map((t, i) => <p key={i}>{t}</p>)}</div>
        {terms ? (
          <label className="flex items-start gap-2 text-xs text-gray-600 mt-2">
            <input type="checkbox" checked={agree} onChange={(e) => onAgree(e.target.checked)} className="mt-0.5" data-testid="rent-cart-terms" />
            <span>I accept the rental terms: <span className="text-gray-500">{terms}</span></span>
          </label>) : null}
        {message && <p className="text-sm text-red-600 mt-2">{message}</p>}
        {standalone && (<>
          <RentalBill totals={totals} testId="rent-totals" />
          <RentalInfoBox totals={totals} settings={ctx.settings} />
          <button data-testid="rent-cart-send" disabled={busy || (loggedIn && terms && !agree)} onClick={onSend}
            className="w-full mt-3 py-2.5 rounded-lg font-semibold text-white disabled:opacity-50" style={{ background: primaryColor }}>
            {busy ? 'Booking…' : loggedIn ? 'Book rental' : 'Log in to book rental'}
          </button>
          <p className="text-[11px] text-gray-400 mt-1 mb-2">Booked instantly when the item is free. You pay the deposit when the store hands it over.</p>
        </>)}
      </>)}
    </div>
  );
}
