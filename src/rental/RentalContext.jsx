// Gives product cards what they need for rentals without passing props through every layout.
// Outside the live storefront (for example the builder preview) the context is null, so no rental UI shows.
import { createContext, useContext } from 'react';

export const RentalContext = createContext(null);
export const useRental = () => useContext(RentalContext);

const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

// What a product card needs to know about renting this product.
export function rentalInfo(product, ctx) {
  const r = product && product.rental;
  if (!ctx || !ctx.enabled || !r) return { canRent: false, rentOnly: false };
  const mode = r.mode;
  const rates = r.rates || {};
  const has = ['hour', 'day', 'week', 'month'].some(k => num(rates[k]));
  if (!has || (mode !== 'rent' && mode !== 'both')) return { canRent: false, rentOnly: false };
  const unit = num(rates.day) ? ['day', rates.day] : num(rates.hour) ? ['hour', rates.hour]
             : num(rates.week) ? ['week', rates.week] : ['month', rates.month];
  // Rental prices and the Rent option are for logged-in customers only.
  if (!ctx.customerToken) {
    if (mode === 'both') return { canRent: false, rentOnly: false };
    return { canRent: true, rentOnly: true, guest: true, fromLabel: 'Rental price after login' };
  }
  return { canRent: true, rentOnly: mode === 'rent', fromLabel: `From ₹${num(unit[1])}/${unit[0]}` };
}
