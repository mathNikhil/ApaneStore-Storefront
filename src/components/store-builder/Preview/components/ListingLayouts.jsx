import React, { useState, useEffect, useRef } from 'react';

// Product-list layouts chosen by the tenant in Step 2 ("Product List Layout").
// They only change HOW the products are laid out. Category display, zoom, colours,
// search and the cart are the same as in the Classic layout.

const sizeLabel = (s) => (s?.label ? s.label : `${s?.size ?? ''}${s?.unit ? ' ' + s.unit : ''}`.trim());

const couponText = (c) => {
  if (!c) return null;
  if (c.type === 'promo') {
    return c.unit === 'percent'
      ? `${c.value}% off — ${c.name || 'Promo'}`
      : `₹${c.value} off — ${c.name || 'Promo'}`;
  }
  return c.unit === 'percent' ? `${c.value}% off with ${c.code}` : `₹${c.value} off with ${c.code}`;
};

// A coupon limited to one variant/size should only show while that one is selected
const couponsFor = (coupons, product, vid, sid) =>
  (coupons || []).filter((c) => {
    if (c.scope !== 'product' || !c.scope_items?.length) return true;
    const pid = String(product.id);
    return c.scope_items.some((key) => {
      const p = String(key).split(':');
      if (p[0] !== pid) return false;
      if (p.length === 1) return true;
      if (p[1] && vid && p[1] !== String(vid)) return false;
      if (p[2] && sid && p[2] !== String(sid)) return false;
      return true;
    });
  });

// ───────────────────────────── Quick-Order row ─────────────────────────────
const QuickOrderRow = ({
  product, categoryName, brandColors, brandFonts, device, onAddToCart, stockMap,
  addToCartLabel, zoomEnabled, autoOpen, applicableCoupons,
}) => {
  const mobile = device === 'mobile';
  const stockOf = (id) => (id && Object.keys(stockMap || {}).length ? (stockMap[String(id)] ?? null) : null);
  const sizeOOS = (id) => { const st = stockOf(id); return st !== null && st <= 0; };
  // Start on the first size that can actually be bought
  const firstBuyable = (sizes) => (sizes || []).find((s) => !sizeOOS(s.id)) || (sizes || [])[0] || null;
  const [vId, setVId] = useState(() => {
    const vs = product.variations || [];
    return (vs.find((v) => (v.sizes || []).some((s) => !sizeOOS(s.id))) || vs[0] || {}).id ?? null;
  });
  const variation = (product.variations || []).find((v) => v.id === vId) || product.variations?.[0] || null;
  const [sId, setSId] = useState(() => firstBuyable(variation?.sizes)?.id ?? null);
  const size = (variation?.sizes || []).find((s) => s.id === sId) || firstBuyable(variation?.sizes);
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const rowRef = useRef(null);

  const productOOS = (product.variations || []).length > 0 &&
    product.variations.every((v) => (v.sizes || []).every((s) => sizeOOS(s.id)));
  const selectedOOS = size ? sizeOOS(size.id) : true;

  const images = (product.images || [])
    .map((img) => (typeof img === 'string' ? img : (img?.url || img?.preview || '')))
    .filter(Boolean);

  const primary = brandColors.primary || '#25D366';
  const buttonColor = brandColors.button || primary;
  const buttonLabel = brandColors.buttonLabel || '#005523';
  const fontHead = brandColors.fontHeader || brandColors.font || '#191C1E';
  const fontBody = brandColors.fontBody || '#556067';
  const border = brandColors.secondary || '#E0E3E6';
  const headingFont = brandFonts?.heading || 'Inter';
  const bodyFont = brandFonts?.body || 'Inter';

  const price = parseFloat(size?.price) || 0;
  const discount = product.discount || 0;
  const original = discount > 0 ? price / (1 - discount / 100) : price;

  const coupons = couponsFor(applicableCoupons, product, variation?.id, size?.id);
  const couponLine = coupons.length ? couponText(coupons[0]) : null;

  // Shared product link: bring this row into view and flash it (and open the picture if zoom is on)
  useEffect(() => {
    if (!autoOpen) return undefined;
    const raf = requestAnimationFrame(() => {
      rowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlight(true);
    });
    const openT = zoomEnabled && images.length ? setTimeout(() => setLightbox(true), 450) : null;
    const hlT = setTimeout(() => setHighlight(false), 3500);
    return () => { cancelAnimationFrame(raf); if (openT) clearTimeout(openT); clearTimeout(hlT); };
  }, [autoOpen]);

  const pickVariation = (id) => {
    const v = (product.variations || []).find((x) => String(x.id) === String(id));
    if (!v) return;
    setVId(v.id);
    setSId(firstBuyable(v.sizes)?.id ?? null);
  };

  const add = () => {
    if (!variation || !size || selectedOOS) return;
    for (let i = 0; i < qty; i++) onAddToCart(product.id, variation.id, size.id);
    setQty(1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
  };

  const selectCls = 'rounded border bg-transparent text-xs py-1 pl-2 pr-6 max-w-[150px] truncate';
  const selectStyle = { borderColor: border, color: fontHead, fontFamily: bodyFont };
  const multiVar = (product.variations?.length || 0) > 1;
  const multiSize = (variation?.sizes?.length || 0) > 1;

  const selects = (multiVar || multiSize) && (
    <div className="flex flex-wrap items-center gap-1.5">
      {multiVar && (
        <select aria-label="Variant" value={variation?.id ?? ''} onChange={(e) => pickVariation(e.target.value)} className={selectCls} style={selectStyle}>
          {product.variations.map((v) => (
            <option key={v.id} value={v.id}>{v.name}</option>
          ))}
        </select>
      )}
      {multiSize && (
        <select aria-label="Size" value={size?.id ?? ''} onChange={(e) => setSId(variation.sizes.find((s) => String(s.id) === e.target.value)?.id ?? null)} className={selectCls} style={selectStyle}>
          {variation.sizes.map((s) => (
            <option key={s.id} value={s.id} disabled={sizeOOS(s.id)}>{sizeLabel(s)}{sizeOOS(s.id) ? ' (out of stock)' : ''}</option>
          ))}
        </select>
      )}
    </div>
  );

  const priceBlock = (
    <div className="text-right flex-shrink-0" style={{ minWidth: mobile ? undefined : 70 }}>
      <div className="text-sm font-bold" style={{ color: productOOS ? fontBody : primary }}>₹{price.toFixed(0)}</div>
      {discount > 0 && (
        <div className="text-[10px] leading-tight">
          <span className="line-through opacity-60" style={{ color: fontBody }}>₹{original.toFixed(0)}</span>{' '}
          <span className="font-bold" style={{ color: primary }}>{Math.round(discount)}% OFF</span>
        </div>
      )}
    </div>
  );

  const stepper = (
    <div className="inline-flex items-center rounded border" style={{ borderColor: border }}>
      <button type="button" aria-label="Decrease" onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-7 h-8 flex items-center justify-center text-sm" style={{ color: fontHead }}>−</button>
      <span className="w-6 text-center text-xs font-semibold" style={{ color: fontHead }}>{qty}</span>
      <button type="button" aria-label="Increase" onClick={() => setQty((q) => q + 1)} className="w-7 h-8 flex items-center justify-center text-sm" style={{ color: fontHead }}>+</button>
    </div>
  );

  const addButton = (
    <button
      type="button"
      onClick={add}
      disabled={productOOS || selectedOOS}
      className="px-4 py-2 rounded text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
      style={productOOS || selectedOOS
        ? { backgroundColor: '#e5e7eb', color: '#9ca3af', cursor: 'not-allowed' }
        : { backgroundColor: justAdded ? primary : buttonColor, color: buttonLabel }}
    >
      {productOOS || selectedOOS ? 'Out of Stock' : justAdded ? 'Added ✓' : addToCartLabel}
    </button>
  );

  const thumb = (sizeCls) => (
    <button
      type="button"
      onClick={() => { if (zoomEnabled && images.length) setLightbox(true); }}
      className={`${sizeCls} rounded border overflow-hidden flex-shrink-0 flex items-center justify-center bg-transparent p-0 ${zoomEnabled && images.length ? 'cursor-zoom-in' : 'cursor-default'}`}
      style={{ borderColor: border, backgroundColor: brandColors.background || '#fff' }}
      aria-label={zoomEnabled && images.length ? 'View picture' : undefined}
    >
      {images[0]
        ? <img src={images[0]} alt={product.name} loading="lazy" className="w-full h-full object-contain" />
        : <span className="material-symbols-outlined text-2xl text-[#bbcbb9]">image</span>}
    </button>
  );

  const lightboxEl = lightbox && (
    <div className="fixed inset-0 bg-black/70 z-[200] flex items-center justify-center p-4" onClick={() => setLightbox(false)}>
      <div className="relative max-w-lg w-full rounded-xl overflow-hidden" style={{ backgroundColor: brandColors.background || '#fff' }} onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => setLightbox(false)} className="absolute top-2 right-2 z-10 bg-black/40 hover:bg-black/60 text-white rounded-full p-1.5">
          <span className="material-symbols-outlined text-lg leading-none">close</span>
        </button>
        <img src={images[0]} alt={product.name} className="w-full max-h-[80vh] object-contain" />
        <div className="p-3 text-sm font-semibold" style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</div>
      </div>
    </div>
  );

  const rowStyle = {
    borderColor: border,
    backgroundColor: brandColors.background || '#fff',
    opacity: productOOS ? 0.75 : 1,
    scrollMarginTop: 80,
    boxShadow: highlight ? `0 0 0 3px ${primary}` : undefined,
    transition: 'box-shadow .3s',
  };

  if (mobile) {
    return (
      <article ref={rowRef} className="rounded-lg border p-2.5 flex gap-2.5" style={rowStyle}>
        {thumb('w-24 min-h-[104px] self-stretch')}
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {categoryName && <span className="text-[9px] uppercase tracking-wide" style={{ color: fontBody }}>{categoryName}</span>}
              <h4 className="text-xs font-bold leading-tight" style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</h4>
            </div>
            {priceBlock}
          </div>
          {selects}
          {couponLine && <div className="text-[10px] font-semibold truncate" style={{ color: primary }}>🏷️ {couponLine}</div>}
          <div className="flex items-center justify-end gap-1.5 pt-1 border-t" style={{ borderColor: `${border}80` }}>
            {stepper}
            {addButton}
          </div>
        </div>
        {lightboxEl}
      </article>
    );
  }

  return (
    <article ref={rowRef} className="rounded-lg border px-4 py-3 grid grid-cols-[80px_minmax(0,1fr)_250px_84px_210px] gap-5 items-center" style={rowStyle}>
      {thumb('w-20 h-20')}
      <div className="min-w-0 flex flex-col gap-1 pr-2">
        {categoryName && <span className="text-[10px] uppercase tracking-wide" style={{ color: fontBody }}>{categoryName}</span>}
        <h4 className="text-sm font-bold" style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</h4>
        {product.description && <p className="text-xs leading-relaxed line-clamp-2" style={{ color: fontBody, fontFamily: bodyFont }}>{product.description}</p>}
        {couponLine && <div className="text-[11px] font-semibold truncate" style={{ color: primary }}>🏷️ {couponLine}</div>}
      </div>
      <div className="flex justify-end">{selects}</div>
      {priceBlock}
      <div className="flex items-center justify-end gap-2">
        {!(productOOS || selectedOOS) && stepper}
        {addButton}
      </div>
      {lightboxEl}
    </article>
  );
};

// One dense list: rows only, nothing else on the page changes
export const QuickOrderList = ({
  products, categoryNameOf, brandColors, brandFonts, device, onAddToCart, stockMap,
  addToCartLabel, zoomEnabled, initialProductId, getCoupons,
}) => (
  <div className={`flex flex-col ${device === 'mobile' ? 'gap-2' : 'gap-2.5'}`}>
    {products.map((product) => (
      <QuickOrderRow
        key={product.id}
        product={product}
        categoryName={categoryNameOf ? categoryNameOf(product) : null}
        brandColors={brandColors}
        brandFonts={brandFonts}
        device={device}
        onAddToCart={onAddToCart}
        stockMap={stockMap}
        addToCartLabel={addToCartLabel}
        zoomEnabled={zoomEnabled}
        autoOpen={initialProductId !== null && initialProductId !== undefined && String(product.id) === String(initialProductId)}
        applicableCoupons={getCoupons ? getCoupons(product) : []}
      />
    ))}
  </div>
);

// ───────────────────────────── Split-Screen category rail ─────────────────────────────
// Always-visible category list on the left, products on the right. Built for 100+ categories:
// the rail scrolls on its own and can be searched.
export const SplitCategoryRail = ({
  categories, selectedCategory, onSelect, totalCount, isSearching, brand, device, imgShape,
}) => {
  const mobile = device === 'mobile';
  const [find, setFind] = useState('');
  const primary = brand.colors.primary;
  const border = brand.colors.secondary || '#E0E3E6';
  const fontBody = brand.colors.fontBody || '#556067';
  const bodyFont = brand.fonts?.body || 'Inter';
  const shown = find.trim()
    ? categories.filter((c) => (c.name || '').toLowerCase().includes(find.trim().toLowerCase()))
    : categories;
  const shapeCls = imgShape === 'circle' ? 'rounded-full' : 'rounded-lg';
  const activeAll = selectedCategory === 'all' && !isSearching;

  const asideCls = mobile
    ? 'sticky top-2 self-start w-[88px] flex-shrink-0 rounded-lg border overflow-y-auto hide-scrollbar max-h-[calc(100vh-110px)]'
    : 'sticky top-4 self-start w-[260px] flex-shrink-0 rounded-lg border overflow-hidden flex flex-col max-h-[calc(100vh-40px)]';

  return (
    <aside aria-label="Categories" className={asideCls} style={{ borderColor: border, backgroundColor: brand.colors.background || '#fff' }}>
      {!mobile && (
        <div className="p-3 border-b" style={{ borderColor: border }}>
          <input
            type="search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            placeholder="Find category..."
            className="w-full rounded border px-2.5 py-1.5 text-xs bg-transparent outline-none"
            style={{ borderColor: border, color: fontBody, fontFamily: bodyFont }}
          />
        </div>
      )}
      <nav className={mobile ? 'flex flex-col' : 'flex flex-col gap-1 p-2 overflow-y-auto'}>
        {!find.trim() && (
          <button
            type="button"
            onClick={() => onSelect('all')}
            className={mobile ? 'px-1.5 py-3 flex flex-col items-center gap-1' : 'px-2.5 py-2 rounded flex items-center justify-between text-xs font-semibold'}
            style={activeAll
              ? { backgroundColor: primary, color: '#fff', fontFamily: bodyFont }
              : { color: fontBody, fontFamily: bodyFont }}
          >
            {mobile ? (
              <>
                <span className="material-symbols-outlined text-lg">apps</span>
                <span className="text-[10px] font-semibold leading-tight text-center">All ({totalCount})</span>
              </>
            ) : (
              <><span>All Products</span><span className="text-[10px] opacity-80">{totalCount}</span></>
            )}
          </button>
        )}
        {shown.map((cat) => {
          const active = selectedCategory === cat.id && !isSearching;
          const img = cat.image?.url || cat.image?.preview;
          const count = (cat.products || []).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelect(cat.id)}
              className={mobile ? 'px-1.5 py-3 flex flex-col items-center gap-1 border-t' : 'px-2.5 py-2 rounded flex items-center justify-between gap-2 text-xs text-left'}
              style={{
                ...(active ? { backgroundColor: primary, color: '#fff' } : { color: fontBody }),
                fontFamily: bodyFont,
                ...(mobile ? { borderColor: `${border}80` } : {}),
              }}
            >
              {mobile ? (
                <>
                  {img
                    ? <img src={img} alt="" loading="lazy" className={`w-8 h-8 object-cover ${shapeCls}`} />
                    : <span className={`w-8 h-8 ${shapeCls} border flex items-center justify-center text-xs font-semibold`} style={{ borderColor: active ? '#fff' : border }}>{cat.name?.charAt(0)}</span>}
                  <span className="text-[10px] font-medium leading-tight text-center break-words w-full">{cat.name}</span>
                  <span className="text-[9px] opacity-70">{count}</span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-2 min-w-0">
                    {img && <img src={img} alt="" loading="lazy" className={`w-6 h-6 object-cover flex-shrink-0 ${shapeCls}`} />}
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="text-[10px] opacity-70 flex-shrink-0">{count}</span>
                </>
              )}
            </button>
          );
        })}
        {shown.length === 0 && <p className="text-xs px-2 py-3 text-center" style={{ color: fontBody }}>No category found</p>}
      </nav>
    </aside>
  );
};

// ───────────────────────────── Bento Box ─────────────────────────────
// A mosaic of tall, wide and compact tiles for small catalogues (about 10 to 60 products).
// Desktop repeats a 6-tile pattern that exactly fills 4 columns x 2 rows:
//   tall | wide wide | compact
//   tall | compact | compact | compact
// Phone and tablet use 2 columns: wide, compact, compact, repeat.
// A last, incomplete group falls back to compact tiles so no holes are left.
const BentoTile = ({
  product, kind, brandColors, brandFonts, onAddToCart, stockMap, addToCartLabel,
  zoomEnabled, autoOpen, applicableCoupons, dense,
}) => {
  const stockOf = (id) => (id && Object.keys(stockMap || {}).length ? (stockMap[String(id)] ?? null) : null);
  const sizeOOS = (id) => { const st = stockOf(id); return st !== null && st <= 0; };
  const firstBuyable = (sizes) => (sizes || []).find((s) => !sizeOOS(s.id)) || (sizes || [])[0] || null;
  const [vId, setVId] = useState(() => {
    const vs = product.variations || [];
    return (vs.find((v) => (v.sizes || []).some((s) => !sizeOOS(s.id))) || vs[0] || {}).id ?? null;
  });
  const variation = (product.variations || []).find((v) => v.id === vId) || product.variations?.[0] || null;
  const [sId, setSId] = useState(() => firstBuyable(variation?.sizes)?.id ?? null);
  const size = (variation?.sizes || []).find((s) => s.id === sId) || firstBuyable(variation?.sizes);
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const ref = useRef(null);

  const productOOS = (product.variations || []).length > 0 &&
    product.variations.every((v) => (v.sizes || []).every((s) => sizeOOS(s.id)));
  const selectedOOS = size ? sizeOOS(size.id) : true;
  const blocked = productOOS || selectedOOS;

  const images = (product.images || [])
    .map((img) => (typeof img === 'string' ? img : (img?.url || img?.preview || '')))
    .filter(Boolean);

  const primary = brandColors.primary || '#25D366';
  const buttonColor = brandColors.button || primary;
  const buttonLabel = brandColors.buttonLabel || '#005523';
  const fontHead = brandColors.fontHeader || brandColors.font || '#191C1E';
  const fontBody = brandColors.fontBody || '#556067';
  const border = brandColors.secondary || '#E0E3E6';
  const headingFont = brandFonts?.heading || 'Inter';
  const bodyFont = brandFonts?.body || 'Inter';

  const price = parseFloat(size?.price) || 0;
  const discount = product.discount || 0;
  const original = discount > 0 ? price / (1 - discount / 100) : price;
  const coupons = couponsFor(applicableCoupons, product, variation?.id, size?.id);
  const couponLine = coupons.length ? couponText(coupons[0]) : null;

  useEffect(() => {
    if (!autoOpen) return undefined;
    const raf = requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlight(true);
    });
    const openT = zoomEnabled && images.length ? setTimeout(() => setLightbox(true), 450) : null;
    const hlT = setTimeout(() => setHighlight(false), 3500);
    return () => { cancelAnimationFrame(raf); if (openT) clearTimeout(openT); clearTimeout(hlT); };
  }, [autoOpen]);

  const pickVariation = (id) => {
    const v = (product.variations || []).find((x) => String(x.id) === String(id));
    if (!v) return;
    setVId(v.id);
    setSId(firstBuyable(v.sizes)?.id ?? null);
  };
  const add = () => {
    if (!variation || !size || blocked) return;
    for (let i = 0; i < qty; i++) onAddToCart(product.id, variation.id, size.id);
    setQty(1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
  };

  const compact = kind === 'compact';
  const multiVar = (product.variations?.length || 0) > 1;
  const multiSize = (variation?.sizes?.length || 0) > 1;
  const selectCls = 'rounded border bg-transparent text-[11px] py-1 pl-1.5 pr-5 min-w-0 flex-1 truncate';
  const selectStyle = { borderColor: border, color: fontHead, fontFamily: bodyFont };

  const selects = (multiVar || multiSize) && (
    <div className={`flex gap-1.5 w-full ${kind === 'market' && dense ? 'flex-col items-stretch' : 'items-center'}`}>
      {multiVar && (
        <select aria-label="Variant" value={variation?.id ?? ''} onChange={(e) => pickVariation(e.target.value)} className={selectCls} style={selectStyle}>
          {product.variations.map((v) => (<option key={v.id} value={v.id}>{v.name}</option>))}
        </select>
      )}
      {multiSize && (
        <select aria-label="Size" value={size?.id ?? ''} onChange={(e) => setSId(variation.sizes.find((s) => String(s.id) === e.target.value)?.id ?? null)} className={selectCls} style={selectStyle}>
          {variation.sizes.map((s) => (
            <option key={s.id} value={s.id} disabled={sizeOOS(s.id)}>{sizeLabel(s)}{sizeOOS(s.id) ? ' (out of stock)' : ''}</option>
          ))}
        </select>
      )}
    </div>
  );

  const priceEl = (
    <div className="flex-shrink-0 leading-tight">
      <div className="text-sm font-bold" style={{ color: productOOS ? fontBody : primary }}>₹{price.toFixed(0)}</div>
      {discount > 0 && (
        <div className="text-[10px]">
          <span className="line-through opacity-60" style={{ color: fontBody }}>₹{original.toFixed(0)}</span>{' '}
          <span className="font-bold" style={{ color: primary }}>{Math.round(discount)}% OFF</span>
        </div>
      )}
    </div>
  );

  const stepper = (
    <div className="inline-flex items-center rounded border" style={{ borderColor: border }}>
      <button type="button" aria-label="Decrease" onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-6 h-7 flex items-center justify-center text-sm" style={{ color: fontHead }}>−</button>
      <span className="w-5 text-center text-xs font-semibold" style={{ color: fontHead }}>{qty}</span>
      <button type="button" aria-label="Increase" onClick={() => setQty((q) => q + 1)} className="w-6 h-7 flex items-center justify-center text-sm" style={{ color: fontHead }}>+</button>
    </div>
  );

  const button = (extra = '') => (
    <button
      type="button"
      onClick={add}
      disabled={blocked}
      className={`py-1.5 px-3 rounded text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap ${extra}`}
      style={blocked
        ? { backgroundColor: '#e5e7eb', color: '#9ca3af', cursor: 'not-allowed' }
        : { backgroundColor: justAdded ? primary : buttonColor, color: buttonLabel }}
    >
      {blocked ? 'Out of Stock' : justAdded ? 'Added ✓' : addToCartLabel}
    </button>
  );

  const picture = (cls) => (
    <button
      type="button"
      onClick={() => { if (zoomEnabled && images.length) setLightbox(true); }}
      className={`${cls} rounded-lg border overflow-hidden flex items-center justify-center p-0 w-full ${zoomEnabled && images.length ? 'cursor-zoom-in' : 'cursor-default'}`}
      style={{ borderColor: border, backgroundColor: brandColors.background || '#fff' }}
      aria-label={zoomEnabled && images.length ? 'View picture' : undefined}
    >
      {images[0]
        ? <img src={images[0]} alt={product.name} loading="lazy" className="w-full h-full object-contain" />
        : <span className="material-symbols-outlined text-3xl text-[#bbcbb9]">image</span>}
    </button>
  );

  const title = (cls) => (
    <h4 className={`font-bold leading-tight ${cls}`} style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</h4>
  );
  const desc = product.description && (
    <p className="text-xs leading-snug line-clamp-2" style={{ color: fontBody, fontFamily: bodyFont }}>{product.description}</p>
  );
  const coupon = couponLine && (
    <div className="text-[10px] font-semibold truncate" style={{ color: primary }}>🏷️ {couponLine}</div>
  );

  const lightboxEl = lightbox && (
    <div className="fixed inset-0 bg-black/70 z-[200] flex items-center justify-center p-4" onClick={() => setLightbox(false)}>
      <div className="relative max-w-lg w-full rounded-xl overflow-hidden" style={{ backgroundColor: brandColors.background || '#fff' }} onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => setLightbox(false)} className="absolute top-2 right-2 z-10 bg-black/40 hover:bg-black/60 text-white rounded-full p-1.5">
          <span className="material-symbols-outlined text-lg leading-none">close</span>
        </button>
        <img src={images[0]} alt={product.name} className="w-full max-h-[80vh] object-contain" />
        <div className="p-3 text-sm font-semibold" style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</div>
      </div>
    </div>
  );

  const shell = {
    borderColor: border,
    backgroundColor: brandColors.background || '#fff',
    opacity: productOOS ? 0.75 : 1,
    scrollMarginTop: 80,
    boxShadow: highlight ? `0 0 0 3px ${primary}` : undefined,
    transition: 'box-shadow .3s',
  };
  const spanCls = kind === 'tall' ? 'row-span-2' : kind === 'wide' ? 'col-span-2' : '';

  if (kind === 'market') {
    return (
      <article ref={ref} className="rounded-lg border overflow-hidden flex flex-col justify-between" style={shell}>
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => { if (zoomEnabled && images.length) setLightbox(true); }}
            className={`relative block w-full p-0 border-0 border-b ${dense ? 'h-32' : 'h-44'} ${zoomEnabled && images.length ? 'cursor-zoom-in' : 'cursor-default'}`}
            style={{ borderColor: border, backgroundColor: brandColors.background || '#fff' }}
            aria-label={zoomEnabled && images.length ? 'View picture' : undefined}
          >
            {images[0]
              ? <img src={images[0]} alt={product.name} loading="lazy" className="w-full h-full object-contain" />
              : <span className="material-symbols-outlined text-4xl text-[#bbcbb9] absolute inset-0 flex items-center justify-center">image</span>}
            {discount > 0 && (
              <span className="absolute top-2 left-2 text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: primary, color: '#fff' }}>
                -{Math.round(discount)}%
              </span>
            )}
          </button>
          <div className={`${dense ? 'p-2' : 'p-3'} flex flex-col gap-1.5`}>
            {title(dense ? 'text-xs' : 'text-sm')}
            {!dense && desc}
            {selects}
            {coupon}
          </div>
        </div>
        <div className={`${dense ? 'p-2 pt-0' : 'p-3 pt-1'} flex flex-col gap-2`}>
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-bold" style={{ color: productOOS ? fontBody : primary }}>₹{price.toFixed(0)}</span>
            {discount > 0 && <span className="text-[11px] line-through opacity-60" style={{ color: fontBody }}>₹{original.toFixed(0)}</span>}
          </div>
          <div className="flex items-center justify-between gap-1.5">
            {!blocked && stepper}
            {button('flex-1 !px-2')}
          </div>
        </div>
        {lightboxEl}
      </article>
    );
  }

  if (kind === 'wide') {
    return (
      <article ref={ref} className={`${spanCls} rounded-xl border p-3 grid grid-cols-[38%_minmax(0,1fr)] gap-3`} style={shell}>
        {picture('h-full min-h-[130px]')}
        <div className="flex flex-col justify-between gap-2 min-w-0">
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex items-start justify-between gap-2">
              {title('text-sm')}
              {priceEl}
            </div>
            {desc}
            {selects}
            {coupon}
          </div>
          <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: `${border}80` }}>
            {!blocked && stepper}
            {button('flex-1')}
          </div>
        </div>
        {lightboxEl}
      </article>
    );
  }

  if (kind === 'tall') {
    return (
      <article ref={ref} className={`${spanCls} rounded-xl border p-3 flex flex-col justify-between gap-3`} style={shell}>
        <div className="flex flex-col gap-2.5 min-w-0">
          {picture('h-52')}
          <div className="flex flex-col gap-1">
            {title('text-sm')}
            {desc}
          </div>
          {selects}
          {coupon}
        </div>
        <div className="pt-2.5 border-t flex flex-col gap-2" style={{ borderColor: `${border}80` }}>
          <div className="flex items-center justify-between gap-2">
            {priceEl}
            {!blocked && stepper}
          </div>
          {button('w-full')}
        </div>
        {lightboxEl}
      </article>
    );
  }

  return (
    <article ref={ref} className="rounded-xl border p-3 flex flex-col justify-between gap-2.5" style={shell}>
      <div className="flex flex-col gap-1.5 min-w-0">
        {picture('h-24')}
        {title('text-xs')}
        {selects}
        {coupon}
      </div>
      <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: `${border}80` }}>
        {priceEl}
        {button('!px-3')}
      </div>
      {lightboxEl}
    </article>
  );
};

const bentoKind = (i, total, wide) => {
  if (wide) {
    // 4-column pattern, 6 tiles per group; an incomplete last group stays compact
    const g = Math.floor(i / 6);
    if ((g + 1) * 6 > total) return 'compact';
    const k = i % 6;
    return k === 0 ? 'tall' : k === 1 ? 'wide' : 'compact';
  }
  // 2-column pattern, 3 tiles per group (wide row + two compact)
  const g = Math.floor(i / 3);
  if ((g + 1) * 3 > total) return 'compact';
  return i % 3 === 0 ? 'wide' : 'compact';
};

export const BentoGrid = ({
  products, brandColors, brandFonts, device, onAddToCart, stockMap,
  addToCartLabel, zoomEnabled, initialProductId, getCoupons,
}) => {
  const wide = device === 'desktop';
  return (
    <div
      className={`grid ${wide ? 'grid-cols-4 gap-4' : 'grid-cols-2 gap-2.5'} items-stretch`}
      style={{ gridAutoFlow: 'row dense' }}
    >
      {products.map((product, i) => (
        <BentoTile
          key={product.id}
          product={product}
          kind={bentoKind(i, products.length, wide)}
          brandColors={brandColors}
          brandFonts={brandFonts}
          onAddToCart={onAddToCart}
          stockMap={stockMap}
          addToCartLabel={addToCartLabel}
          zoomEnabled={zoomEnabled}
          autoOpen={initialProductId !== null && initialProductId !== undefined && String(product.id) === String(initialProductId)}
          applicableCoupons={getCoupons ? getCoupons(product) : []}
        />
      ))}
    </div>
  );
};

// ───────────────────────────── Marketplace ─────────────────────────────
// Category icon row on top, then a dense card grid (4 columns on desktop, 2 on phone and tablet).
// Only real data is shown: the discount badge appears when the product has a discount set.
// There is no countdown timer and no "bestseller" style tag, because nothing in the store feeds them.
export const MarketplaceCategoryRow = ({ categories, selectedCategory, onSelect, brand, device, imgShape, isSearching, totalCount }) => {
  const [open, setOpen] = useState(false);
  const mobile = device !== 'desktop';
  const visible = mobile ? 3 : 6;
  const list = categories || [];
  const shown = open ? list : list.slice(0, visible);
  const hidden = list.length - shown.length;
  const primary = brand.colors.primary || '#25D366';
  const fontBody = brand.colors.fontBody || '#556067';
  const fontHead = brand.colors.fontHeader || '#191C1E';
  const border = brand.colors.secondary || '#E0E3E6';
  const bodyFont = brand.fonts?.body || 'Inter';
  const round = imgShape === 'square' ? 'rounded-lg' : 'rounded-full';
  const dot = mobile ? 'w-11 h-11' : 'w-12 h-12';
  const allOn = selectedCategory === 'all' && !isSearching;

  const item = (key, label, on, onClick, inner) => (
    <button key={key} type="button" onClick={onClick} className="flex flex-col items-center gap-1 min-w-0 bg-transparent border-0 p-0">
      <div className={`${dot} ${round} border-2 overflow-hidden flex items-center justify-center`}
        style={{ borderColor: on ? primary : border, backgroundColor: on ? primary : 'transparent', color: on ? '#fff' : fontBody }}>
        {inner}
      </div>
      <span className="text-[10px] sm:text-xs leading-tight text-center w-full truncate" style={{ color: on ? primary : fontHead, fontFamily: bodyFont, fontWeight: on ? 700 : 500 }}>{label}</span>
    </button>
  );

  return (
    <section aria-label="Categories" className="rounded-lg border p-3 mb-4" style={{ borderColor: border, backgroundColor: brand.colors.background || '#fff' }}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold" style={{ color: fontHead, fontFamily: bodyFont }}>Shop by category</span>
        {list.length > visible && (
          <button type="button" onClick={() => setOpen((o) => !o)} className="text-xs font-semibold bg-transparent border-0 p-0" style={{ color: primary }}>
            {open ? 'Show less' : `See all ${list.length}`}
          </button>
        )}
      </div>
      <div className={`grid ${mobile ? 'grid-cols-5' : 'grid-cols-8'} gap-2.5`}>
        {item('all', `All (${totalCount})`, allOn, () => onSelect('all'), <span className="material-symbols-outlined text-xl">apps</span>)}
        {shown.map((c) => {
          const img = c.image?.url || c.image?.preview;
          return item(c.id, c.name, selectedCategory === c.id && !isSearching, () => onSelect(c.id),
            img ? <img src={img} alt="" className="w-full h-full object-cover" /> : <span className="text-sm font-bold">{(c.name || '?').charAt(0)}</span>);
        })}
        {!open && hidden > 0 && item('more', `+${hidden} more`, false, () => setOpen(true), <span className="material-symbols-outlined text-xl">more_horiz</span>)}
      </div>
    </section>
  );
};

export const MarketplaceToolbar = ({ title, count, sortBy, onSort, brand }) => {
  const fontHead = brand.colors.fontHeader || '#191C1E';
  const border = brand.colors.secondary || '#E0E3E6';
  return (
    <div className="flex items-center justify-between gap-2 mb-3">
      <span className="text-sm font-bold truncate" style={{ color: fontHead, fontFamily: brand.fonts?.heading || 'Inter' }}>
        {title} <span className="font-normal opacity-60">({count})</span>
      </span>
      <select aria-label="Sort products" value={sortBy} onChange={(e) => onSort(e.target.value)}
        className="rounded border bg-transparent text-xs py-1 pl-2 pr-6 flex-shrink-0" style={{ borderColor: border, color: fontHead, fontFamily: brand.fonts?.body || 'Inter' }}>
        <option value="recommended">Sort: Recommended</option>
        <option value="price-asc">Price: Low to High</option>
        <option value="price-desc">Price: High to Low</option>
        <option value="discount">Biggest discount</option>
        <option value="name">Name A to Z</option>
      </select>
    </div>
  );
};

// Used by the tab to sort the list before it is paged
export const sortProducts = (list, sortBy) => {
  if (!sortBy || sortBy === 'recommended') return list;
  const priceOf = (p) => {
    const sz = (p.variations || []).flatMap((v) => v.sizes || []).map((s) => parseFloat(s.price)).filter((n) => !Number.isNaN(n));
    return sz.length ? Math.min(...sz) : 0;
  };
  const out = [...list];
  if (sortBy === 'price-asc') out.sort((a, b) => priceOf(a) - priceOf(b));
  else if (sortBy === 'price-desc') out.sort((a, b) => priceOf(b) - priceOf(a));
  else if (sortBy === 'discount') out.sort((a, b) => (b.discount || 0) - (a.discount || 0));
  else if (sortBy === 'name') out.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  return out;
};

export const MarketplaceGrid = ({
  products, brandColors, brandFonts, device, onAddToCart, stockMap,
  addToCartLabel, zoomEnabled, initialProductId, getCoupons,
}) => {
  const dense = device !== 'desktop';
  return (
    <div className={`grid ${dense ? 'grid-cols-2 gap-2.5' : 'grid-cols-4 gap-4'} items-stretch`}>
      {products.map((product) => (
        <BentoTile
          key={product.id}
          product={product}
          kind="market"
          dense={dense}
          brandColors={brandColors}
          brandFonts={brandFonts}
          onAddToCart={onAddToCart}
          stockMap={stockMap}
          addToCartLabel={addToCartLabel}
          zoomEnabled={zoomEnabled}
          autoOpen={initialProductId !== null && initialProductId !== undefined && String(product.id) === String(initialProductId)}
          applicableCoupons={getCoupons ? getCoupons(product) : []}
        />
      ))}
    </div>
  );
};
