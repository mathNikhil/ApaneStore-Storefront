// Amounts for one rental cart line. Uses the server quote when we have it (logged in), otherwise the same rule locally.
// Money model: no advance. The deposit is the only money held. Rent (plus GST) is taken from it when the item comes back.
import { cheapestCombination, hoursFor, money } from './pricing';

function build(rental, gst, deposit, lateFeePerDay, graceHours, text) {
  const rentTotal = money(rental + gst);
  return { rental, gst, rentTotal, deposit, due: deposit, lateFeePerDay, graceHours, text,
    refund: money(Math.max(0, deposit - rentTotal)), extraAtReturn: money(Math.max(0, rentTotal - deposit)) };
}

export function estimateLine(line, settings = {}) {
  const s = new Date(line.start).getTime(), e = new Date(line.end).getTime();
  const rates = line.rates || {};
  const combo = e > s ? cheapestCombination(hoursFor(s, e), rates) : null;
  const qty = Number(line.quantity) || 1;
  const rental = combo ? money(combo.total * qty) : 0;
  const pct = line.gstPercent != null ? Number(line.gstPercent) : (Number(settings.gstPercent) || 0);
  const gst = money(rental * pct / 100);
  const deposit = money((Number(line.deposit) || 0) * qty);
  const dayRate = Number(rates.day) || (Number(rates.hour) ? Number(rates.hour) * 24 : 0);
  const lateFeePerDay = money(dayRate * qty * (Number(settings.lateFeePercent) || 0) / 100);
  return build(rental, gst, deposit, lateFeePerDay, Number(settings.graceHours) || 0, combo ? combo.parts.map(p => `${p.count} ${p.unit}${p.count > 1 ? 's' : ''} × ₹${p.rate}`).join(' + ') : '');
}

export function effectiveLine(line, quote, settings) {
  if (!quote || quote.available === false && quote.unavailableReason === 'ERROR') return estimateLine(line, settings);
  return build(Number(quote.rentalAmount), Number(quote.gstAmount) || 0, Number(quote.depositAmount), Number(quote.lateFeePerDay), Number(quote.graceHours), quote.breakdownText);
}

export function sumLines(list) {
  const t = { rental: 0, gst: 0, rentTotal: 0, deposit: 0, due: 0, lateFeePerDay: 0, graceHours: 0, refund: 0, extraAtReturn: 0, gstPercent: 0 };
  list.forEach(x => { t.rental += x.rental; t.gst += x.gst; t.rentTotal += x.rentTotal; t.deposit += x.deposit; t.due += x.due; t.lateFeePerDay += x.lateFeePerDay; t.graceHours = Math.max(t.graceHours, x.graceHours); });
  t.refund = Math.max(0, t.deposit - t.rentTotal); t.extraAtReturn = Math.max(0, t.rentTotal - t.deposit);
  Object.keys(t).forEach(k => { t[k] = money(t[k]); });
  t.gstPercent = t.rental > 0 && t.gst > 0 ? Math.round(t.gst / t.rental * 10000) / 100 : 0;
  return t;
}
