import React, { useState, useEffect, useRef } from 'react';
import { sanitizeRichText } from '../../../../utils/richText';
import ThumbImg from './ThumbImg';
import ProductReviews, { ReviewsLink } from '../reviews/ProductReviews';
import { useRental, rentalInfo } from '../../../../rental/RentalContext';
import RentalPanel from '../../../../rental/RentalPanel';

// Product-list layouts chosen by the tenant in Step 2 ("Product List Layout").
// They only change HOW the products are laid out. Category display, zoom, colours,
// search and the cart are the same as in the Classic layout.

// Each picture slider starts at a random moment and waits a slightly different time between
// pictures, so the tiles on a page do not all change at the same instant.
export const startStaggeredSlide = (advance) => {
  let timer = null; let stopped = false;
  const loop = (first) => {
    timer = setTimeout(() => { if (stopped) return; advance(); loop(false); }, first ? 500 + Math.random() * 3500 : 2600 + Math.random() * 2600);
  };
  loop(true);
  return () => { stopped = true; clearTimeout(timer); };
};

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


// Picture list of a product, in the order the tenant uploaded them
const imgUrls = (product) => (product.images || [])
  .map((img) => (typeof img === 'string' ? img : (img?.url || img?.preview || '')))
  .filter(Boolean);

// Same Classic rules: a variant can point at one of the product's pictures (imageIndex)
const variantImageIndex = (v, count) =>
  (v && v.imageIndex !== undefined && v.imageIndex !== null && v.imageIndex < count ? v.imageIndex : 0);

// Buy | Rent buttons for rentable products (Rent only for rent-only products). Used by the compact layouts.
const RentCta = ({ rent, primary, buttonColor, buttonLabel, blocked, justAdded, onBuy, onRent, className = '' }) => (
  rent.rentOnly ? (
    <button type="button" data-testid="rent-only-btn" onClick={(e) => { e.stopPropagation(); onRent(); }}
      className={`py-1.5 px-4 rounded text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap ${className}`}
      style={{ backgroundColor: buttonColor, color: buttonLabel }}>Rent</button>
  ) : (
    <div className={`flex rounded overflow-hidden border-2 ${className}`} data-testid="buy-rent-split" style={{ borderColor: primary }}>
      <button type="button" data-testid="split-buy" onClick={(e) => { e.stopPropagation(); onBuy(); }} disabled={blocked}
        className="flex-1 py-1.5 px-3 text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
        style={blocked ? { backgroundColor: '#e5e7eb', color: '#9ca3af', cursor: 'not-allowed' } : { backgroundColor: justAdded ? primary : buttonColor, color: buttonLabel }}>
        {blocked ? 'Out of Stock' : justAdded ? 'Added ✓' : 'Buy'}
      </button>
      <button type="button" data-testid="split-rent" onClick={(e) => { e.stopPropagation(); onRent(); }}
        className="flex-1 py-1.5 px-3 text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
        style={{ backgroundColor: '#fff', color: primary }}>Rent</button>
    </div>
  )
);

// Variant chips (with their picture as a small swatch) and size pills, like the Classic card
const VariantPicker = ({
  product, images, variation, size, onPickVariation, onPickSize, sizeOOS, brandColors, bodyFont, dense,
}) => {
  const primary = brandColors.primary || '#25D366';
  const secondary = brandColors.secondary || '#E0E3E6';
  const fontBody = brandColors.fontBody || '#556067';
  const buttonLabel = brandColors.buttonLabel || '#005523';
  const variations = product.variations || [];
  const sizes = variation?.sizes || [];
  if (variations.length <= 1 && sizes.length === 0) return null;
  const chip = dense ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs';
  const pill = dense ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs';
  return (
    <div className="flex flex-col gap-1.5 w-full" style={{ fontFamily: bodyFont }}>
      {variations.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {variations.map((v) => {
            const swatch = (v.imageIndex !== undefined && v.imageIndex !== null) ? images[v.imageIndex] : null;
            const on = variation?.id === v.id;
            return (
              <button key={v.id} type="button" onClick={(e) => { e.stopPropagation(); onPickVariation(v.id); }}
                className={`flex items-center gap-1 ${chip} rounded-full border-2 transition-all bg-transparent`}
                style={on ? { borderColor: primary, backgroundColor: `${primary}15`, color: primary } : { borderColor: secondary, color: fontBody }}>
                {swatch && <img src={swatch} alt="" className="w-4 h-4 rounded-full object-cover" />}
                {v.name}
              </button>
            );
          })}
        </div>
      )}
      {sizes.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {sizes.map((sz) => {
            const oos = sizeOOS(sz.id);
            const on = size?.id === sz.id;
            return (
              <button key={sz.id} type="button" onClick={(e) => { e.stopPropagation(); if (!oos) onPickSize(sz.id); }}
                className={`${pill} rounded-full border-2 transition-all font-medium`}
                style={oos ? { borderColor: '#e5e7eb', color: '#aaa', cursor: 'not-allowed', textDecoration: 'line-through', backgroundColor: 'transparent' }
                  : on ? { borderColor: primary, backgroundColor: primary, color: buttonLabel }
                  : { borderColor: secondary, color: fontBody, backgroundColor: 'transparent' }}>
                {sizeLabel(sz)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

// Big picture with arrows and dots (when there are several pictures)
const ImageStage = ({ images, active, setActive, onOpen, canZoom, className, badge, bg, border, primary, name, fit = 'cover' }) => {
  const go = (e, d) => { e.stopPropagation(); setActive((active + d + images.length) % images.length); };
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className={`relative overflow-hidden ${canZoom ? 'cursor-zoom-in' : 'cursor-default'} ${className}`}
      style={{ borderColor: border, backgroundColor: bg }}
    >
      {images[active]
        ? <img src={images[active]} alt={name} loading="lazy" className={`absolute inset-0 w-full h-full ${fit === 'contain' ? 'object-contain' : 'object-cover object-top'}`} />
        : <span className="material-symbols-outlined text-4xl text-[#bbcbb9] absolute inset-0 flex items-center justify-center">image</span>}
      {badge}
      {images.length > 1 && (
        <>
          <button type="button" aria-label="Previous picture" onClick={(e) => go(e, -1)} className="absolute left-1 top-1/2 -translate-y-1/2 bg-black/30 hover:bg-black/50 text-white rounded-full p-0.5 border-0">
            <span className="material-symbols-outlined text-base leading-none block">chevron_left</span>
          </button>
          <button type="button" aria-label="Next picture" onClick={(e) => go(e, 1)} className="absolute right-1 top-1/2 -translate-y-1/2 bg-black/30 hover:bg-black/50 text-white rounded-full p-0.5 border-0">
            <span className="material-symbols-outlined text-base leading-none block">chevron_right</span>
          </button>
          <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1">
            {images.map((_, i) => (
              <button key={i} type="button" aria-label={`Picture ${i + 1}`} onClick={(e) => { e.stopPropagation(); setActive(i); }}
                className="w-1.5 h-1.5 rounded-full p-0 border-0"
                style={{ backgroundColor: i === active ? primary : 'rgba(255,255,255,0.75)' }} />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

// Click a picture or a name: full product details, same content as the Classic quick view
const ProductDetailModal = ({
  product, images, imgIdx, setImgIdx, variation, size, onPickVariation, onPickSize, sizeOOS,
  price, original, discount, couponLine, qty, setQty, onAdd, blocked, justAdded, addToCartLabel,
  brandColors, brandFonts, onClose, initialMode = 'buy',
}) => {
  const rentalCtx = useRental();
  const rent = rentalInfo(product, rentalCtx);
  const [mode, setMode] = useState(initialMode);
  const rentMode = mode === 'rent' && rent.canRent;
  const panelRef = useRef(null);
  const [rentStatus, setRentStatus] = useState({ canSend: false, busy: false, done: false, loggedIn: false });
  const variantLabel = [variation && variation.name, size && sizeLabel(size)].filter(Boolean).join(', ');
  const primary = brandColors.primary || '#25D366';
  const buttonColor = brandColors.button || primary;
  const buttonLabel = brandColors.buttonLabel || '#005523';
  const fontHead = brandColors.fontHeader || brandColors.font || '#191C1E';
  const fontBody = brandColors.fontBody || '#556067';
  const border = brandColors.secondary || '#E0E3E6';
  const headingFont = brandFonts?.heading || 'Inter';
  const bodyFont = brandFonts?.body || 'Inter';
  const bg = brandColors.background || '#FFFFFF';

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);

  return (
    <div className="fixed inset-0 bg-black/70 z-[200] flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="relative w-full sm:max-w-2xl sm:rounded-xl rounded-t-2xl max-h-[95vh] overflow-y-auto" style={{ backgroundColor: bg }} onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Close" onClick={onClose} className="absolute top-2 right-2 z-20 bg-black/40 hover:bg-black/60 text-white rounded-full p-1.5 border-0">
          <span className="material-symbols-outlined text-lg leading-none">close</span>
        </button>
        <div className="flex flex-col sm:flex-row">
          <div className="sm:w-1/2 flex-shrink-0 flex flex-col">
            <ImageStage
              images={images} active={imgIdx} setActive={setImgIdx} onOpen={() => {}} canZoom={false} fit="contain"
              className="w-full aspect-[3/4] sm:aspect-auto sm:flex-1 sm:min-h-[420px]"
              bg={bg} border={border} primary={primary} name={product.name}
              badge={discount > 0 ? (
                <span className="absolute top-2 left-2 text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: primary, color: '#fff' }}>-{Math.round(discount)}%</span>
              ) : null}
            />
            {images.length > 1 && (
              <div className="flex gap-1.5 justify-center px-3 py-2 overflow-x-auto">
                {images.map((src, i) => (
                  <button key={i} type="button" onClick={() => setImgIdx(i)} className="w-11 h-11 rounded border-2 overflow-hidden p-0 flex-shrink-0 bg-transparent"
                    style={{ borderColor: i === imgIdx ? primary : 'transparent' }}>
                    <img src={src} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col justify-between p-4 sm:w-1/2 sm:border-l" style={{ borderColor: `${border}80` }}>
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="font-semibold text-base" style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</h3>
                {product.description && <p className="text-xs mt-1 whitespace-pre-line" style={{ color: fontBody, fontFamily: bodyFont }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.description) }} />}
              </div>
              <div className="flex items-center gap-2">
                {(rent.rentOnly || rentMode)
                  ? <span className="text-xl font-bold" style={{ color: primary }}>{rent.fromLabel}</span>
                  : <span className="text-xl font-bold" style={{ color: primary }}>₹{price.toFixed(2)}</span>}
                {discount > 0 && !rent.rentOnly && !rentMode && (
                  <>
                    <span className="text-sm line-through opacity-60" style={{ color: fontBody }}>₹{original.toFixed(2)}</span>
                    <span className="text-xs font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: `${primary}20`, color: primary }}>{Math.round(discount)}% OFF</span>
                  </>
                )}
              </div>
              <VariantPicker product={product} images={images} variation={variation} size={size}
                onPickVariation={onPickVariation} onPickSize={onPickSize} sizeOOS={sizeOOS}
                brandColors={brandColors} bodyFont={bodyFont} />
              {couponLine && !rent.rentOnly && !rentMode && <div className="text-xs font-semibold" style={{ color: primary }}>🏷️ {couponLine}</div>}
              {rent.canRent && !rent.rentOnly && !rentMode && rent.fromLabel && <p className="text-xs" data-testid="modal-rent-hint" style={{ color: fontBody }}>Rent: {rent.fromLabel}</p>}
              {rentMode && <RentalPanel ref={panelRef} product={product} ctx={rentalCtx} variantLabel={variantLabel} variantKey={variation && size ? `${variation.id}:${size.id}` : ''} primaryColor={primary} fontColor={fontHead} bodyColor={fontBody} onStatus={setRentStatus} />}
            </div>
            {rent.canRent ? (() => {
              const rentAction = () => { const r = panelRef.current && panelRef.current.submit(); if (r === 'added') { onClose(); if (rentalCtx.goToCart) rentalCtx.goToCart(); } };
              const rentLabel = rentMode ? 'Add rental to cart' : 'Rent';
              const rentDisabled = rentMode && !rentStatus.canSend;
              if (rentMode && rentStatus.done) return <button type="button" data-testid="rent-done-btn" onClick={onClose} className="w-full mt-4 py-2.5 rounded-lg font-semibold text-sm" style={{ backgroundColor: buttonColor, color: buttonLabel }}>Done</button>;
              if (rent.rentOnly) return (
                <button type="button" data-testid="modal-rent-only" onClick={rentAction} disabled={rentDisabled}
                  className="w-full mt-4 py-2.5 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: buttonColor, color: buttonLabel }}>{rentLabel}</button>);
              return (
                <div className="flex mt-4 rounded-lg overflow-hidden border-2" data-testid="modal-buy-rent-split" style={{ borderColor: primary }}>
                  <button type="button" data-testid="modal-buy" onClick={rentMode ? () => setMode('buy') : onAdd} disabled={!rentMode && blocked}
                    className="flex-1 py-2.5 font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={rentMode ? { backgroundColor: '#fff', color: primary } : { backgroundColor: blocked ? '#e5e7eb' : buttonColor, color: blocked ? '#9ca3af' : buttonLabel }}>
                    {!rentMode && blocked ? 'Out of Stock' : 'Buy'}
                  </button>
                  <button type="button" data-testid="modal-rent" onClick={rentMode ? rentAction : () => setMode('rent')} disabled={rentDisabled}
                    className="flex-1 py-2.5 font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={rentMode ? { backgroundColor: buttonColor, color: buttonLabel } : { backgroundColor: '#fff', color: primary }}>{rentLabel}</button>
                </div>);
            })() : (
            <div className="flex items-center gap-2 mt-4">
              {!blocked && (
                <div className="inline-flex items-center rounded border" style={{ borderColor: border }}>
                  <button type="button" aria-label="Decrease" onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-8 h-9 flex items-center justify-center text-sm bg-transparent border-0" style={{ color: fontHead }}>−</button>
                  <span className="w-6 text-center text-sm font-semibold" style={{ color: fontHead }}>{qty}</span>
                  <button type="button" aria-label="Increase" onClick={() => setQty((q) => q + 1)} className="w-8 h-9 flex items-center justify-center text-sm bg-transparent border-0" style={{ color: fontHead }}>+</button>
                </div>
              )}
              <button type="button" onClick={onAdd} disabled={blocked}
                className="flex-1 py-2.5 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90"
                style={blocked ? { backgroundColor: '#e5e7eb', color: '#9ca3af', cursor: 'not-allowed' } : { backgroundColor: justAdded ? primary : buttonColor, color: buttonLabel }}>
                {blocked ? 'Out of Stock' : justAdded ? 'Added ✓' : addToCartLabel}
              </button>
            </div>)}
          </div>
        </div>
        <ProductReviews productId={product.id} />
      </div>
    </div>
  );
};

// ───────────────────────────── Quick-Order row ─────────────────────────────
const QuickOrderRow = ({
  product, categoryName, brandColors, brandFonts, device, onAddToCart, stockMap,
  addToCartLabel, zoomEnabled, autoOpen, applicableCoupons, autoSlide, onProductOpen, onProductClose,
}) => {
  const mobile = device === 'mobile';
  const rentalCtx = useRental();
  const rent = rentalInfo(product, rentalCtx);
  const [openMode, setOpenMode] = useState('buy');
  const images = imgUrls(product);
  const stockOf = (id) => (id && product?.rental?.mode !== 'rent' && Object.keys(stockMap || {}).length ? (stockMap[String(id)] ?? null) : null);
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
  const [imgIdx, setImgIdx] = useState(() => variantImageIndex(variation, images.length));
  // The details window has its own picture position, so changing pictures there never moves the card behind it.
  const [modalIdx, setModalIdx] = useState(0);
  const rowRef = useRef(null);

  const productOOS = (product.variations || []).length > 0 &&
    product.variations.every((v) => (v.sizes || []).every((s) => sizeOOS(s.id)));
  const selectedOOS = size ? sizeOOS(size.id) : true;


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
    const openT = zoomEnabled ? setTimeout(() => setLightbox(true), 450) : null;
    const hlT = setTimeout(() => setHighlight(false), 3500);
    return () => { cancelAnimationFrame(raf); if (openT) clearTimeout(openT); clearTimeout(hlT); };
  }, [autoOpen]);

  // Same as Classic: rotate the pictures on their own when the tenant turned auto-slide on
  useEffect(() => {
    if (!autoSlide || images.length <= 1 || lightbox) return undefined;
    return startStaggeredSlide(() => setImgIdx((i) => (i + 1) % images.length));
  }, [autoSlide, images.length, lightbox]);

  // Keep the address bar on the product while its details are open (storefront only)
  useEffect(() => { if (lightbox) setModalIdx(imgIdx); }, [lightbox]);
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (lightbox) { wasOpenRef.current = true; if (onProductOpen) onProductOpen(product); }
    else if (wasOpenRef.current) { wasOpenRef.current = false; if (onProductClose) onProductClose(); }
  }, [lightbox]);

  const pickVariation = (id) => {
    const v = (product.variations || []).find((x) => String(x.id) === String(id));
    if (!v) return;
    setVId(v.id);
    setSId(firstBuyable(v.sizes)?.id ?? null);
    setImgIdx(variantImageIndex(v, images.length));
  };
  const pickModalVariation = (id) => {
    const v = (product.variations || []).find((x) => String(x.id) === String(id));
    if (!v) return;
    setVId(v.id);
    setSId(firstBuyable(v.sizes)?.id ?? null);
    setModalIdx(variantImageIndex(v, images.length));
  };

  const add = () => {
    if (!variation || !size || selectedOOS) return;
    for (let i = 0; i < qty; i++) onAddToCart(product.id, variation.id, size.id);
    setQty(1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
  };

  const multiVar = (product.variations?.length || 0) > 1;
  const multiSize = (variation?.sizes?.length || 0) > 1;

  const selects = (multiVar || (variation?.sizes?.length || 0) > 0) && (
    <VariantPicker
      product={product}
      images={images}
      variation={variation}
      size={size}
      onPickVariation={pickVariation}
      onPickSize={(id) => setSId(id)}
      sizeOOS={sizeOOS}
      brandColors={brandColors}
      bodyFont={bodyFont}
      dense={mobile}
    />
  );

  const priceBlock = (
    <div className="text-right flex-shrink-0" style={{ minWidth: mobile ? undefined : 70 }}>
      <div className="text-sm font-bold" style={{ color: productOOS && !rent.canRent ? fontBody : primary }}>{rent.rentOnly ? rent.fromLabel : `₹${price.toFixed(0)}`}</div>
      {rent.canRent && !rent.rentOnly && rent.fromLabel && <div className="text-[10px] leading-tight" style={{ color: fontBody }}>Rent: {rent.fromLabel}</div>}
      {discount > 0 && !rent.rentOnly && (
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

  const buyButton = (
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
      onClick={() => { if (zoomEnabled) setLightbox(true); }}
      className={`${sizeCls} relative rounded border overflow-hidden flex-shrink-0 flex items-center justify-center bg-transparent p-0 ${zoomEnabled ? 'cursor-pointer' : 'cursor-default'}`}
      style={{ borderColor: border, backgroundColor: brandColors.background || '#fff' }}
      aria-label={zoomEnabled ? 'View details' : undefined}
    >
      {images[imgIdx]
        ? <ThumbImg src={images[imgIdx]} alt={product.name} loading="lazy" decoding="async" className="w-full h-full object-cover object-top" />
        : <span className="material-symbols-outlined text-2xl text-[#bbcbb9]">image</span>}
      {images.length > 1 && (
        <span className="absolute bottom-0.5 right-0.5 text-[9px] leading-none px-1 py-0.5 rounded bg-black/55 text-white">{imgIdx + 1}/{images.length}</span>
      )}
    </button>
  );

  const lightboxEl = lightbox && (
    <ProductDetailModal
      product={product} images={images} imgIdx={modalIdx} setImgIdx={setModalIdx}
      variation={variation} size={size} onPickVariation={pickModalVariation} onPickSize={(id) => setSId(id)} sizeOOS={sizeOOS}
      price={price} original={original} discount={discount} couponLine={couponLine}
      qty={qty} setQty={setQty} onAdd={() => { add(); setLightbox(false); setOpenMode('buy'); }}
      blocked={productOOS || selectedOOS} justAdded={justAdded} addToCartLabel={addToCartLabel}
      brandColors={brandColors} brandFonts={brandFonts} onClose={() => { setLightbox(false); setOpenMode('buy'); }} initialMode={openMode}
    />
  );
  const addButton = rent.canRent
    ? <RentCta rent={rent} primary={primary} buttonColor={buttonColor} buttonLabel={buttonLabel} blocked={productOOS || selectedOOS} justAdded={justAdded}
        onBuy={add} onRent={() => { setOpenMode('rent'); setLightbox(true); }} />
    : buyButton;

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
              <h4 className={`text-xs font-bold leading-tight ${zoomEnabled ? 'cursor-pointer' : ''}`} onClick={() => { if (zoomEnabled) setLightbox(true); }} style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</h4>
              {!zoomEnabled && <ReviewsLink productId={product.id} onOpen={() => setLightbox(true)} />}
            </div>
            {priceBlock}
          </div>
          {selects}
          {couponLine && <div className="text-[10px] font-semibold truncate" style={{ color: primary }}>🏷️ {couponLine}</div>}
          <div className="flex items-center justify-end gap-1.5 pt-1 border-t" style={{ borderColor: `${border}80` }}>
            {!rent.canRent && stepper}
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
        <h4 className={`text-sm font-bold ${zoomEnabled ? 'cursor-pointer' : ''}`} onClick={() => { if (zoomEnabled) setLightbox(true); }} style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</h4>
        {!zoomEnabled && <ReviewsLink productId={product.id} onOpen={() => setLightbox(true)} />}
        {product.description && <p className="text-xs leading-relaxed line-clamp-2" style={{ color: fontBody, fontFamily: bodyFont }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.description) }} />}
        {couponLine && <div className="text-[11px] font-semibold truncate" style={{ color: primary }}>🏷️ {couponLine}</div>}
      </div>
      <div className="flex justify-end">{selects}</div>
      {priceBlock}
      <div className="flex items-center justify-end gap-2">
        {!rent.canRent && !(productOOS || selectedOOS) && stepper}
        {addButton}
      </div>
      {lightboxEl}
    </article>
  );
};

// One dense list: rows only, nothing else on the page changes
export const QuickOrderList = ({
  products, categoryNameOf, brandColors, brandFonts, device, onAddToCart, stockMap,
  addToCartLabel, zoomEnabled, initialProductId, getCoupons, autoSlide, onProductOpen, onProductClose,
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
        autoSlide={autoSlide}
        onProductOpen={onProductOpen}
        onProductClose={onProductClose}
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
    <aside aria-label="Categories" className={asideCls} style={{
      borderColor: border,
      backgroundColor: brand.colors.background || '#fff',
      top: 'calc(var(--store-sticky-top, 0px) + var(--home-bar-h, 0px) + 8px)',
      maxHeight: 'calc(100vh - var(--store-sticky-top, 0px) - var(--home-bar-h, 0px) - 96px)',
    }}>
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
  zoomEnabled, autoOpen, applicableCoupons, dense, autoSlide, onProductOpen, onProductClose,
}) => {
  const rentalCtx = useRental();
  const rent = rentalInfo(product, rentalCtx);
  const [openMode, setOpenMode] = useState('buy');
  const images = imgUrls(product);
  const stockOf = (id) => (id && product?.rental?.mode !== 'rent' && Object.keys(stockMap || {}).length ? (stockMap[String(id)] ?? null) : null);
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
  const [imgIdx, setImgIdx] = useState(() => variantImageIndex(variation, images.length));
  // The details window has its own picture position, so changing pictures there never moves the card behind it.
  const [modalIdx, setModalIdx] = useState(0);
  const ref = useRef(null);

  const productOOS = (product.variations || []).length > 0 &&
    product.variations.every((v) => (v.sizes || []).every((s) => sizeOOS(s.id)));
  const selectedOOS = size ? sizeOOS(size.id) : true;
  const blocked = productOOS || selectedOOS;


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
    const openT = zoomEnabled ? setTimeout(() => setLightbox(true), 450) : null;
    const hlT = setTimeout(() => setHighlight(false), 3500);
    return () => { cancelAnimationFrame(raf); if (openT) clearTimeout(openT); clearTimeout(hlT); };
  }, [autoOpen]);

  // Same as Classic: rotate the pictures on their own when the tenant turned auto-slide on
  useEffect(() => {
    if (!autoSlide || images.length <= 1 || lightbox) return undefined;
    return startStaggeredSlide(() => setImgIdx((i) => (i + 1) % images.length));
  }, [autoSlide, images.length, lightbox]);

  // Keep the address bar on the product while its details are open (storefront only)
  useEffect(() => { if (lightbox) setModalIdx(imgIdx); }, [lightbox]);
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (lightbox) { wasOpenRef.current = true; if (onProductOpen) onProductOpen(product); }
    else if (wasOpenRef.current) { wasOpenRef.current = false; if (onProductClose) onProductClose(); }
  }, [lightbox]);

  const pickVariation = (id) => {
    const v = (product.variations || []).find((x) => String(x.id) === String(id));
    if (!v) return;
    setVId(v.id);
    setSId(firstBuyable(v.sizes)?.id ?? null);
    setImgIdx(variantImageIndex(v, images.length));
  };
  const pickModalVariation = (id) => {
    const v = (product.variations || []).find((x) => String(x.id) === String(id));
    if (!v) return;
    setVId(v.id);
    setSId(firstBuyable(v.sizes)?.id ?? null);
    setModalIdx(variantImageIndex(v, images.length));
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

  const selects = (multiVar || (variation?.sizes?.length || 0) > 0) && (
    <VariantPicker
      product={product}
      images={images}
      variation={variation}
      size={size}
      onPickVariation={pickVariation}
      onPickSize={(id) => setSId(id)}
      sizeOOS={sizeOOS}
      brandColors={brandColors}
      bodyFont={bodyFont}
      dense={kind !== 'tall' && kind !== 'wide'}
    />
  );

  const priceEl = (
    <div className="flex-shrink-0 leading-tight">
      <div className="text-sm font-bold" style={{ color: productOOS && !rent.canRent ? fontBody : primary }}>{rent.rentOnly ? rent.fromLabel : `₹${price.toFixed(0)}`}</div>
      {rent.canRent && !rent.rentOnly && rent.fromLabel && <div className="text-[10px]" style={{ color: fontBody }}>Rent: {rent.fromLabel}</div>}
      {discount > 0 && !rent.rentOnly && (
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

  const buyButton = (extra = '') => (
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

  const canZoom = zoomEnabled;
  const openGallery = () => { if (canZoom) setLightbox(true); };
  const picture = (cls) => (
    <ImageStage
      images={images} active={imgIdx} setActive={setImgIdx} onOpen={openGallery} canZoom={canZoom}
      className={`${cls} rounded-lg border w-full`}
      bg={brandColors.background || '#fff'} border={border} primary={primary} name={product.name}
    />
  );

  const title = (cls) => (
    <>
      <h4 className={`font-bold leading-tight ${cls} ${zoomEnabled ? 'cursor-pointer' : ''}`} onClick={() => { if (zoomEnabled) setLightbox(true); }} style={{ color: fontHead, fontFamily: headingFont }}>{product.name}</h4>
      {!zoomEnabled && <ReviewsLink productId={product.id} onOpen={() => setLightbox(true)} />}
    </>
  );
  const desc = product.description && (
    <p className="text-xs leading-snug line-clamp-2" style={{ color: fontBody, fontFamily: bodyFont }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.description) }} />
  );
  const coupon = couponLine && (
    <div className="text-[10px] font-semibold truncate" style={{ color: primary }}>🏷️ {couponLine}</div>
  );

  const lightboxEl = lightbox && (
    <ProductDetailModal
      product={product} images={images} imgIdx={modalIdx} setImgIdx={setModalIdx}
      variation={variation} size={size} onPickVariation={pickModalVariation} onPickSize={(id) => setSId(id)} sizeOOS={sizeOOS}
      price={price} original={original} discount={discount} couponLine={couponLine}
      qty={qty} setQty={setQty} onAdd={() => { add(); setLightbox(false); setOpenMode('buy'); }}
      blocked={blocked} justAdded={justAdded} addToCartLabel={addToCartLabel}
      brandColors={brandColors} brandFonts={brandFonts} onClose={() => { setLightbox(false); setOpenMode('buy'); }} initialMode={openMode}
    />
  );
  const button = (extra = '') => (rent.canRent
    ? <RentCta rent={rent} primary={primary} buttonColor={buttonColor} buttonLabel={buttonLabel} blocked={blocked} justAdded={justAdded}
        onBuy={add} onRent={() => { setOpenMode('rent'); setLightbox(true); }} className={extra} />
    : buyButton(extra));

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
          <ImageStage
            images={images} active={imgIdx} setActive={setImgIdx} onOpen={openGallery} canZoom={canZoom}
            className={`w-full border-b ${dense ? 'h-32' : 'h-44'}`}
            bg={brandColors.background || '#fff'} border={border} primary={primary} name={product.name}
            badge={discount > 0 ? (
              <span className="absolute top-2 left-2 text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: primary, color: '#fff' }}>
                -{Math.round(discount)}%
              </span>
            ) : null}
          />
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
            {!blocked && !rent.canRent && stepper}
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
              <div className="min-w-0 flex flex-col gap-1">{title('text-sm')}</div>
              {priceEl}
            </div>
            {desc}
            {selects}
            {coupon}
          </div>
          <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: `${border}80` }}>
            {!blocked && !rent.canRent && stepper}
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
            {!blocked && !rent.canRent && stepper}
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
  addToCartLabel, zoomEnabled, initialProductId, getCoupons, autoSlide, onProductOpen, onProductClose,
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
          autoSlide={autoSlide}
          onProductOpen={onProductOpen}
          onProductClose={onProductClose}
        />
      ))}
    </div>
  );
};

// ───────────────────────────── Showcase Bento ─────────────────────────────
// A separate layout from Bento Box. Each tile is one full product picture with the name and
// price on it. A small round arrow in the corner opens the product details (same details window
// as the other layouts, where the shopper picks a size and adds to cart or rents).
const ShowcaseTile = ({
  product, kind, brandColors, brandFonts, stockMap, addToCartLabel, onAddToCart,
  autoOpen, applicableCoupons, autoSlide, onProductOpen, onProductClose,
}) => {
  const rentalCtx = useRental();
  const rent = rentalInfo(product, rentalCtx);
  const [openMode, setOpenMode] = useState('buy');
  const images = imgUrls(product);
  const stockOf = (id) => (id && product?.rental?.mode !== 'rent' && Object.keys(stockMap || {}).length ? (stockMap[String(id)] ?? null) : null);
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
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const [imgIdx, setImgIdx] = useState(() => variantImageIndex(variation, images.length));
  // The details window has its own picture position, so changing pictures there never moves the tile behind it.
  const [modalIdx, setModalIdx] = useState(0);
  const ref = useRef(null);

  const productOOS = (product.variations || []).length > 0 &&
    product.variations.every((v) => (v.sizes || []).every((s) => sizeOOS(s.id)));
  const selectedOOS = size ? sizeOOS(size.id) : true;
  const blocked = productOOS || selectedOOS;

  const primary = brandColors.primary || '#25D366';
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
    const openT = setTimeout(() => setOpen(true), 450);
    const hlT = setTimeout(() => setHighlight(false), 3500);
    return () => { cancelAnimationFrame(raf); clearTimeout(openT); clearTimeout(hlT); };
  }, [autoOpen]);

  useEffect(() => {
    if (!autoSlide || images.length <= 1 || open) return undefined;
    return startStaggeredSlide(() => setImgIdx((i) => (i + 1) % images.length));
  }, [autoSlide, images.length, open]);

  useEffect(() => { if (open) setModalIdx(imgIdx); }, [open]);
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open) { wasOpenRef.current = true; if (onProductOpen) onProductOpen(product); }
    else if (wasOpenRef.current) { wasOpenRef.current = false; if (onProductClose) onProductClose(); }
  }, [open]);

  const pickVariation = (id) => {
    const v = (product.variations || []).find((x) => String(x.id) === String(id));
    if (!v) return;
    setVId(v.id);
    setSId(firstBuyable(v.sizes)?.id ?? null);
    setModalIdx(variantImageIndex(v, images.length));
  };
  const add = () => {
    if (!variation || !size || blocked) return;
    for (let i = 0; i < qty; i++) onAddToCart(product.id, variation.id, size.id);
    setQty(1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
  };
  const openDetails = () => { setOpenMode(rent.rentOnly ? 'rent' : 'buy'); setOpen(true); };

  const big = kind === 'big';
  const spanCls = kind === 'big' ? 'col-span-2 row-span-2' : kind === 'wide' ? 'col-span-2' : kind === 'tall' ? 'row-span-2' : '';
  const showPrice = rent.rentOnly ? rent.fromLabel : `₹${price.toFixed(0)}`;

  return (
    <article
      ref={ref}
      data-testid="showcase-tile"
      className={`${spanCls} relative overflow-hidden rounded-2xl`}
      style={{
        backgroundColor: `${primary}18`,
        opacity: productOOS ? 0.8 : 1,
        scrollMarginTop: 80,
        boxShadow: highlight ? `0 0 0 3px ${primary}` : undefined,
        transition: 'box-shadow .3s',
      }}
    >
      {images.length > 0
        ? images.map((src, k) => (
          <img key={k} src={src} alt={k === imgIdx ? product.name : ''} loading={k === 0 ? 'lazy' : 'eager'}
            className="absolute inset-0 w-full h-full object-cover"
            style={{ opacity: k === (imgIdx % images.length) ? 1 : 0, transition: 'opacity .7s ease' }} />
        ))
        : <div className="absolute inset-0 flex items-center justify-center text-5xl font-bold opacity-30" style={{ color: primary, fontFamily: headingFont }}>{(product.name || '?').charAt(0)}</div>}
      <div className="absolute inset-x-0 bottom-0 h-3/5 pointer-events-none" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.62), rgba(0,0,0,0))' }} />
      {discount > 0 && !productOOS && (
        <span className="absolute top-2.5 left-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: primary, color: '#fff' }}>-{Math.round(discount)}%</span>
      )}
      {productOOS && <span className="absolute top-2.5 left-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/90 text-gray-700">Out of stock</span>}
      {images.length > 1 && (
        <div className="absolute top-3 right-3 flex gap-1 pointer-events-none" aria-hidden="true">
          {images.slice(0, 6).map((_, k) => (
            <span key={k} className="rounded-full" style={{ width: 6, height: 6, backgroundColor: '#fff', opacity: k === (imgIdx % images.length) ? 1 : 0.45, boxShadow: '0 0 2px rgba(0,0,0,.4)' }} />
          ))}
        </div>
      )}
      <div className="absolute left-3 bottom-3 right-14 min-w-0 text-white">
        <h4 className={`font-bold leading-tight line-clamp-2 ${big ? 'text-lg' : 'text-sm'}`} style={{ fontFamily: headingFont }}>{product.name}</h4>
        <div className={`font-semibold mt-0.5 ${big ? 'text-base' : 'text-xs'}`} style={{ fontFamily: bodyFont }}>
          {showPrice}
          {discount > 0 && !productOOS && <span className="ml-1.5 line-through opacity-70 font-normal">₹{original.toFixed(0)}</span>}
        </div>
      </div>
      <button
        type="button"
        data-testid="showcase-arrow"
        aria-label={`View details of ${product.name}`}
        onClick={openDetails}
        className="absolute right-3 bottom-3 w-9 h-9 rounded-full flex items-center justify-center border-0 shadow-md transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        style={{ backgroundColor: brandColors.button || primary, color: brandColors.buttonLabel || '#fff' }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
      {open && (
        <ProductDetailModal
          product={product} images={images} imgIdx={modalIdx} setImgIdx={setModalIdx}
          variation={variation} size={size} onPickVariation={pickVariation} onPickSize={(id) => setSId(id)} sizeOOS={sizeOOS}
          price={price} original={original} discount={discount} couponLine={couponLine}
          qty={qty} setQty={setQty} onAdd={() => { add(); setOpen(false); setOpenMode('buy'); }}
          blocked={blocked} justAdded={justAdded} addToCartLabel={addToCartLabel}
          brandColors={brandColors} brandFonts={brandFonts} onClose={() => { setOpen(false); setOpenMode('buy'); }}
          initialMode={openMode}
        />
      )}
    </article>
  );
};

// Pattern repeats every 5 tiles on desktop (4 columns) and every 3 on phone/tablet (2 columns),
// so the grid has no holes. An incomplete last group uses small tiles.
const showcaseKind = (i, total, wide) => {
  const size = wide ? 5 : 3;
  const g = Math.floor(i / size);
  if ((g + 1) * size > total) return 'small';
  const k = i % size;
  if (wide) return (g % 2 === 0 ? ['big', 'small', 'small', 'small', 'small'] : ['tall', 'wide', 'tall', 'small', 'small'])[k];
  return (g % 2 === 0 ? ['wide', 'small', 'small'] : ['tall', 'small', 'small'])[k];
};

export const ShowcaseGrid = ({
  products, brandColors, brandFonts, device, onAddToCart, stockMap,
  addToCartLabel, initialProductId, getCoupons, autoSlide, onProductOpen, onProductClose,
}) => {
  const wide = device === 'desktop';
  return (
    <div
      className={`grid ${wide ? 'grid-cols-4 gap-4' : 'grid-cols-2 gap-2.5'}`}
      style={{ gridAutoFlow: 'row dense', gridAutoRows: wide ? '200px' : '150px' }}
    >
      {products.map((product, i) => (
        <ShowcaseTile
          key={product.id}
          product={product}
          kind={showcaseKind(i, products.length, wide)}
          brandColors={brandColors}
          brandFonts={brandFonts}
          onAddToCart={onAddToCart}
          stockMap={stockMap}
          addToCartLabel={addToCartLabel}
          autoOpen={initialProductId !== null && initialProductId !== undefined && String(product.id) === String(initialProductId)}
          applicableCoupons={getCoupons ? getCoupons(product) : []}
          autoSlide={autoSlide}
          onProductOpen={onProductOpen}
          onProductClose={onProductClose}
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
      <div className={`grid ${mobile ? 'grid-cols-5' : 'grid-cols-8'} gap-2.5 ${open ? 'max-h-[40vh] overflow-y-auto' : ''}`}>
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
  addToCartLabel, zoomEnabled, initialProductId, getCoupons, autoSlide, onProductOpen, onProductClose,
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
          autoSlide={autoSlide}
          onProductOpen={onProductOpen}
          onProductClose={onProductClose}
        />
      ))}
    </div>
  );
};
