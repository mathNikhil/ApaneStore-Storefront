// Buy again / Book again helpers. They rebuild cart lines from what a customer bought or booked
// before, always at TODAY'S price and options. Anything that no longer exists is skipped and named.

export const NOT_REPEATABLE = ['cancelled', 'rejected', 'returned', 'no_show', 'refunded'];

const findProduct = (categories, id) => {
  for (const c of categories || []) {
    const m = (c.products || []).find((p) => String(p.id) === String(id));
    if (m) return m;
  }
  return null;
};

// The stylist or staff member the customer used last time, when the service was "any staff".
const staffOf = (it) => {
  if (it.selectedStaff) return it.selectedStaff;
  const s = Array.isArray(it.selectedSlots) && it.selectedSlots[0];
  if (s && s.staffName && s.staffName !== 'All Staff') return s.staffName;
  return it.preferredStaff || '';
};

// items: past order items (or staff history rows). Returns { ok: [...], skipped: [names] }.
export function resolveRepeat(items, categories) {
  const ok = [];
  const skipped = [];
  const seen = new Set();
  for (const it of items || []) {
    const name = (it && (it.productName || it.name)) || 'An item';
    if (!it || !it.productId) { skipped.push(name); continue; }
    const key = [it.productId, it.variationId || '', it.sizeId || ''].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const product = findProduct(categories, it.productId);
    if (!product) { skipped.push(name); continue; }
    const vars = product.variations || [];
    if (vars.length) {
      const v = vars.find((x) => x.id === it.variationId);
      const sz = v && (v.sizes || []).find((x) => x.id === it.sizeId);
      if (!v || !sz) { skipped.push(name); continue; }
    }
    ok.push({
      product,
      variationId: it.variationId,
      sizeId: it.sizeId,
      quantity: Math.max(1, Math.min(99, parseInt(it.quantity, 10) || 1)),
      preferredStaff: staffOf(it),
      name: (it.productName || it.name) || product.name || name,
    });
  }
  return { ok, skipped };
}

// Adds the resolved lines to the cart. A service line is added once (the customer picks a new time).
export function addRepeats(list, addToCart, isService) {
  for (const r of list) {
    addToCart(r.product, r.variationId, r.sizeId, { quantity: isService ? 1 : r.quantity, preferredStaff: r.preferredStaff });
  }
  return list.length;
}

export const skippedText = (skipped, added) => {
  if (!skipped.length) return '';
  const names = skipped.slice(0, 3).join(', ') + (skipped.length > 3 ? ` and ${skipped.length - 3} more` : '');
  return added > 0
    ? `${names} can't be repeated because the store changed or removed it. The rest are in your cart.`
    : `${names} can't be repeated because the store changed or removed it.`;
};
