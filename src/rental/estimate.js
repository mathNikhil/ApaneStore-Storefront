// Amounts for one rental cart line. Uses the server quote when we have it (logged in), otherwise the same rule locally.
import { cheapestCombination, hoursFor, money } from './pricing';

export function estimateLine(line, settings = {}) {
  const s = new Date(line.start).getTime(), e = new Date(line.end).getTime();
  const rates = line.rates || {};
  const combo = e > s ? cheapestCombination(hoursFor(s, e), rates) : null;
  const qty = Number(line.quantity) || 1;
  const rental = combo ? money(combo.total * qty) : 0;
  const deposit = money((Number(line.deposit) || 0) * qty);
  const advance = money(rental * (Number(settings.advancePercent) || 0) / 100);
  const dayRate = Number(rates.day) || (Number(rates.hour) ? Number(rates.hour) * 24 : 0);
  const lateFeePerDay = money(dayRate * qty * (Number(settings.lateFeePercent) || 0) / 100);
  return { rental, deposit, advance, lateFeePerDay, due: money(advance + deposit), graceHours: Number(settings.graceHours) || 0, text: combo ? combo.parts.map(p => `${p.count} ${p.unit}${p.count > 1 ? 's' : ''} × ₹${p.rate}`).join(' + ') : '' };
}

export function effectiveLine(line, quote, settings) {
  if (!quote) return estimateLine(line, settings);
  return { rental: Number(quote.rentalAmount), deposit: Number(quote.depositAmount), advance: Number(quote.advanceAmount), lateFeePerDay: Number(quote.lateFeePerDay), due: Number(quote.totalDueAtBooking), graceHours: Number(quote.graceHours), text: quote.breakdownText };
}

export function sumLines(list) {
  const t = { rental: 0, deposit: 0, advance: 0, lateFeePerDay: 0, due: 0, graceHours: 0 };
  list.forEach(x => { t.rental += x.rental; t.deposit += x.deposit; t.advance += x.advance; t.lateFeePerDay += x.lateFeePerDay; t.due += x.due; t.graceHours = Math.max(t.graceHours, x.graceHours); });
  Object.keys(t).forEach(k => { t[k] = money(t[k]); });
  return t;
}
