// Small shared store for what customers are told about stock.
//   buy:  per-product "low stock" numbers from the catalog (count is shown only when stock is at or below it)
//   rent: { productId: { variantKey: [freeNow, totalUnits] } } for options that are low or out. A missing entry means "available".
import { useSyncExternalStore } from 'react';

let state = { buyThresholds: {}, defaultBuy: 10, rent: {} };
const subs = new Set();
export const setStockInfo = (patch) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
export const useStockInfo = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => state);

// Text for a buy size, or '' when the customer needs no warning.
export function buyNote(info, productId, stock) {
  if (stock === null || stock === undefined || stock <= 0) return '';
  const t = info.buyThresholds && info.buyThresholds[String(productId)] != null ? info.buyThresholds[String(productId)] : info.defaultBuy;
  return stock <= t ? `Only ${stock} left` : '';
}

// Note for a rent option: { tone: 'bad'|'warn', text } or null when it is simply available.
export function rentNote(info, productId, variantKey) {
  const e = info.rent && info.rent[String(productId)] && info.rent[String(productId)][variantKey || ''];
  if (!e) return null;
  const [free, total] = e;
  if (total === 0) return { tone: 'bad', text: 'Not available to rent right now.' };
  if (free === 0) return { tone: 'warn', text: 'All units are out with customers right now. Pick later dates to check.' };
  return { tone: 'warn', text: `Only ${free} left to rent.` };
}
