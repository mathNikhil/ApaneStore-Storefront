import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import ThumbImg from './ThumbImg';
import { isSlowNetwork } from '../../../../utils/network';
import { useImageTicket } from '../../../../utils/imageQueue';
import ReactDOM from 'react-dom';
import { setProductUrl, clearProductUrl } from '../../../../utils/productSlug';
import { sanitizeRichText } from '../../../../utils/richText';
import ProductReviews, { ReviewsLink } from '../reviews/ProductReviews';
import { useRental, rentalInfo } from '../../../../rental/RentalContext';
import RentalPanel from '../../../../rental/RentalPanel';
import { useStockInfo, buyNote } from '../../../../rental/stockInfo';
import { startStaggeredSlide } from './ListingLayouts';

const PreviewProductCard = ({
  product,
  onAddToCart,
  brandColors,
  zoomEnabled = true,
  autoSlide = false,
  priority = false,
  cardIndex,
  brandFonts = { heading: 'Inter', body: 'Inter' },
  addToCartLabel = 'Add to Cart',
  autoOpen = false,
  stockMap = {},
  applicableCoupons = [],
  dineInLabel = 'Dine In',
  booking = {},
}) => {
  const [selectedVariation, setSelectedVariation] = useState(product.variations?.[0] || null);
  const [selectedSize, setSelectedSize] = useState(product.variations?.[0]?.sizes?.[0] || null);
  const [quantity, setQuantity] = useState(1);
  // Renting needs the same choice as buying: which variant and which size.
  const variantLabel = [selectedVariation && selectedVariation.name, selectedSize && (selectedSize.label || `${selectedSize.size || ''}${selectedSize.unit ? ' ' + selectedSize.unit : ''}`)].filter(Boolean).join(', ');

  // Rental: only active inside a live rental store, for products set to Rent or Rent and sell.
  const rentalCtx = useRental();
  const rent = rentalInfo(product, rentalCtx);
  const [modalMode, setModalMode] = useState('buy');
  const rentPanelRef = React.useRef(null);
  const [rentStatus, setRentStatus] = useState({ canSend: false, busy: false, done: false, loggedIn: false });
  const rentMode = modalMode === 'rent' && rent.canRent;
  // Buy | Rent: tapping either opens the product view on that side. A rent-only product just has Rent.
  const openQuick = () => setQuickViewOpen(true);
  const openRent = () => { setModalMode('rent'); setQuickViewOpen(true); };
  const openRentFromModal = () => setModalMode('rent');

  const pri = brandColors?.primary || '#006d2f';
  const rentButton = rent.canRent && (rent.rentOnly ? (
    <button type="button" data-testid="rent-only-btn" onClick={(e) => { e.stopPropagation(); openRent(); }}
      className="w-full mt-2 py-2 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90"
      style={{ background: brandColors?.button || pri, color: brandColors?.buttonLabel || '#fff' }}>
      Rent
    </button>
  ) : (
    <div className="flex mt-2 rounded-lg overflow-hidden border-2" data-testid="buy-rent-split" style={{ borderColor: pri }}>
      <button type="button" data-testid="split-buy" onClick={(e) => { e.stopPropagation(); openQuick(); }}
        className="flex-1 py-2 font-semibold text-sm transition-opacity hover:opacity-90"
        style={{ background: brandColors?.button || pri, color: brandColors?.buttonLabel || '#fff' }}>Buy</button>
      <button type="button" data-testid="split-rent" onClick={(e) => { e.stopPropagation(); openRent(); }}
        className="flex-1 py-2 font-semibold text-sm transition-opacity hover:opacity-90"
        style={{ background: '#fff', color: pri }}>Rent</button>
    </div>
  ));

  // Stock helpers
  const getSizeStock = (sizeId) => {
    if (!sizeId || Object.keys(stockMap).length === 0) return null; // null = no inventory data
    return stockMap[String(sizeId)] ?? null;
  };
  const stockInfo = useStockInfo();
  const isSizeOutOfStock = (sizeId) => {
    if (rent.rentOnly || rentMode) return false; // rent stock is a separate pool, counted from rental units
    const stock = getSizeStock(sizeId);
    return stock !== null && stock <= 0;
  };
  const isProductOutOfStock = product.variations?.every(v =>
    v.sizes?.every(s => isSizeOutOfStock(s.id))
  ) || false;

  const images = (product.images || []).map(img =>
    typeof img === 'string' ? img : (img?.url || img?.preview || '')
  ).filter(Boolean);

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  // Gallery photos are mounted one at a time: the visible one first, the next
  // one only after the visible one has finished loading. Mounting all of them
  // (hidden at opacity 0) made every card download its whole gallery up front.
  const [slowNet] = useState(isSlowNetwork);
  const [reached, setReached] = useState(() => new Set([0]));
  // Width of the photo slot, measured before first paint, decides whether the
  // small copy is enough (grid cards) or the full one is needed (big single-column cards).
  const slotRef = useRef(null);
  const [slotW, setSlotW] = useState(null);
  useLayoutEffect(() => {
    const w = slotRef.current ? slotRef.current.clientWidth : 0;
    setSlotW(w || 0);
  }, []);
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const wantThumb = slotW > 0 && slotW * dpr <= 520;
  const [loaded, setLoaded] = useState(() => new Set());
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;
  const markLoaded = (idx) => setLoaded(prev => (prev.has(idx) ? prev : new Set(prev).add(idx)));
  // Photos load in on-screen order through a small queue (utils/imageQueue.js).
  // A card asks for its turn once it is near the screen.
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (inView) return undefined;
    const el = slotRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some(e => e.isIntersecting)) { setInView(true); io.disconnect(); }
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);
  const rank = typeof cardIndex === 'number' ? cardIndex : 500;
  const first = useImageTicket(rank, inView && images.length > 0);
  const second = useImageTicket(1000 + rank, inView && !slowNet && images.length > 1 && loaded.size > 0);
  // Hand each turn back as soon as that photo has arrived (or failed).
  useEffect(() => { if (loaded.size > 0) first.release(); }, [loaded]);
  useEffect(() => { if (loaded.size > 1) second.release(); }, [loaded]);
  useEffect(() => {
    setReached(prev => {
      const want = [activeImageIndex];
      if (images.length > 1 && !slowNet && second.granted && loaded.has(activeImageIndex)) want.push((activeImageIndex + 1) % images.length);
      if (want.every(i => prev.has(i))) return prev;
      const n = new Set(prev);
      want.forEach(i => n.add(i));
      return n;
    });
  }, [activeImageIndex, loaded, images.length, second.granted]);
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  useEffect(() => { if (!quickViewOpen) setModalMode('buy'); }, [quickViewOpen]);
  const cardRef = useRef(null);
  const [highlight, setHighlight] = useState(false);
  const [couponModalOpen, setCouponModalOpen] = useState(false);

  // Filter coupons down to those valid for the currently selected variant/size.
  // scope_items keys are "pid:vid:sid" — a coupon scoped to a specific variant
  // should only show when that variant (and optionally that size) is selected.
  const visibleCoupons = applicableCoupons.filter(c => {
    if (c.scope !== 'product' || !c.scope_items?.length) return true; // all/category coupons always show
    const pid = String(product.id);
    const vid = selectedVariation ? String(selectedVariation.id) : null;
    const sid = selectedSize ? String(selectedSize.id) : null;
    return c.scope_items.some(key => {
      const parts = String(key).split(':');
      if (parts[0] !== pid) return false;          // wrong product
      if (parts.length === 1) return true;          // product-level, no variant restriction
      if (parts[1] && vid && parts[1] !== vid) return false; // wrong variation
      if (parts[2] && sid && parts[2] !== sid) return false; // wrong size
      return true;
    });
  });

  // Best coupon label for banner (highest value)
  const bestCoupon = visibleCoupons.length > 0 ? visibleCoupons[0] : null;
  const bestCouponLabel = bestCoupon
    ? bestCoupon.type === 'promo'
      ? bestCoupon.unit === 'percent'
        ? `${bestCoupon.value}% off — ${bestCoupon.name || 'Promo'}`
        : `₹${bestCoupon.value} off — ${bestCoupon.name || 'Promo'}`
      : bestCoupon.unit === 'percent'
        ? `${bestCoupon.value}% off with ${bestCoupon.code}`
        : `₹${bestCoupon.value} off with ${bestCoupon.code}`
    : null;

  const hasMultipleOptions = (product.variations?.length || 0) > 1 ||
    (product.variations?.[0]?.sizes?.length || 0) > 1;

  // Deep link (/product/<slug>-<id>): bring the card into view, flash a ring
  // around it, then open the quick-view. Scroll waits a frame so the grid has
  // laid out; the modal opens after the scroll so closing it leaves the
  // customer sitting on the right product instead of at the top of the page.
  useEffect(() => {
    if (!autoOpen) return;
    const raf = requestAnimationFrame(() => {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlight(true);
    });
    // Scroll + highlight always happen. The modal is a tenant setting
    // (zoomEnabled), so only open it when the tenant has it turned on.
    const openT = zoomEnabled ? setTimeout(() => setQuickViewOpen(true), 450) : null;
    const hlT = setTimeout(() => setHighlight(false), 3500);
    return () => { cancelAnimationFrame(raf); if (openT) clearTimeout(openT); clearTimeout(hlT); };
  }, [autoOpen]);

  // Keep the address bar pointing at the product while its modal is open,
  // and return to the store root when it closes (replaceState, so the back
  // button isn't trapped). Only clears on an actual open -> close transition.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (quickViewOpen) {
      wasOpenRef.current = true;
      setProductUrl(product);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      clearProductUrl();
    }
  }, [quickViewOpen]);

  useEffect(() => {
    if (images.length <= 1 || !autoSlide || slowNet) return;
    return startStaggeredSlide(() => {
      setActiveImageIndex(prev => {
        const next = (prev + 1) % images.length;
        return loadedRef.current.has(next) ? next : prev;
      });
    });
  }, [images.length, autoSlide]);

  const goToImage = (idx) => setActiveImageIndex((idx + images.length) % images.length);

  const handleCardImageClick = () => {
    if (zoomEnabled) openQuick();
  };

  const handleAddToCart = () => {
    if (zoomEnabled && hasMultipleOptions) { setQuickViewOpen(true); return; }
    if (selectedVariation && selectedSize) {
      for (let i = 0; i < quantity; i++) {
        onAddToCart(product.id, selectedVariation.id, selectedSize.id);
      }
      setQuantity(1);
    }
  };

  const handleAddToCartFromModal = () => {
    if (selectedVariation && selectedSize) {
      onAddToCart(product.id, selectedVariation.id, selectedSize.id);
      setQuickViewOpen(false);
    }
  };

  const handleVariationSelect = (v) => {
    setSelectedVariation(v);
    setSelectedSize(v.sizes?.[0] || null);
    if (v.imageIndex !== undefined && v.imageIndex !== null && v.imageIndex < images.length) {
      setActiveImageIndex(v.imageIndex);
    } else {
      setActiveImageIndex(0);
    }
  };

  // Apply premiumPercent for named staff sizes (service stores)
  const applyPremium = (basePrice, sizeName) => {
    const staffMember = (booking.staffMembers || []).find(sm => sm.name === sizeName);
    const pct = staffMember?.premiumPercent || 0;
    return pct > 0 ? Math.round(basePrice * (1 + pct / 100)) : basePrice;
  };

  const cardBasePrice = parseFloat(selectedSize?.price || product.variations?.[0]?.sizes?.[0]?.price) || 0;
  const cardPrice = applyPremium(cardBasePrice, selectedSize?.size || product.variations?.[0]?.sizes?.[0]?.size);
  const discount = product.discount || 0;
  const cardOriginalPrice = discount > 0 ? cardPrice / (1 - discount / 100) : cardPrice;
  const selectedBasePrice = parseFloat(selectedSize?.price) || 0;
  const selectedPrice = applyPremium(selectedBasePrice, selectedSize?.size);
  const selectedOriginalPrice = discount > 0 ? selectedPrice / (1 - discount / 100) : selectedPrice;

  const primaryColor = brandColors.primary || '#25D366';
  const buttonLabelColor = brandColors.buttonLabel || '#005523';
  const fontColor = brandColors.fontHeader || brandColors.font || '#191C1E';
  const fontBodyColor = brandColors.fontBody || '#556067';
  const headingFont = brandFonts?.heading || 'Inter';
  const bodyFont = brandFonts?.body || 'Inter';
  const secondaryColor = brandColors.secondary || '#E0E3E6';
  const buttonColor = brandColors.button || primaryColor;

  const quickViewModal = quickViewOpen && (
    <div
      className="fixed inset-0 bg-black/70 z-[200] flex items-end sm:items-center justify-center"
      onClick={() => setQuickViewOpen(false)}
    >
      <div
        className="w-full sm:max-w-2xl sm:rounded-xl rounded-t-2xl max-h-[95vh] overflow-y-auto overflow-hidden"
        style={{ backgroundColor: brandColors.background || '#FFFFFF' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* close button */}
        <button
          onClick={() => setQuickViewOpen(false)}
          className="absolute top-2 right-2 z-10 bg-black/40 hover:bg-black/60 text-white rounded-full p-1.5 transition-colors"
        >
          <span className="material-symbols-outlined text-lg leading-none">close</span>
        </button>

        {/* layout: single col on mobile, two col on desktop */}
        <div className="flex flex-col sm:flex-row sm:min-h-[420px] sm:overflow-hidden">

          {/* LEFT — image */}
          <div className="relative sm:w-1/2 aspect-[3/4] sm:aspect-auto sm:self-stretch flex-shrink-0 sm:rounded-l-xl overflow-hidden"
            style={{ backgroundColor: brandColors.background || '#FFFFFF' }}>
            {images.length > 0 ? (
              <>
                {images.map((img, idx) => reached.has(idx) && (
                  <img key={img.id || idx} src={typeof img === 'string' ? img : img?.url} alt={product.name}
                    loading="lazy" decoding="async" onLoad={() => markLoaded(idx)} onError={() => markLoaded(idx)}
                    className="absolute inset-0 w-full h-full object-contain transition-opacity duration-500"
                    style={{ opacity: idx === activeImageIndex ? 1 : 0 }} />
                ))}
                {images.length > 1 && (
                  <>
                    <button onClick={() => goToImage(activeImageIndex - 1)} className="absolute left-1 top-1/2 -translate-y-1/2 text-white bg-black/30 hover:bg-black/50 rounded-full p-1 transition-colors">
                      <span className="material-symbols-outlined text-lg">chevron_left</span>
                    </button>
                    <button onClick={() => goToImage(activeImageIndex + 1)} className="absolute right-1 top-1/2 -translate-y-1/2 text-white bg-black/30 hover:bg-black/50 rounded-full p-1 transition-colors">
                      <span className="material-symbols-outlined text-lg">chevron_right</span>
                    </button>
                    <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
                      {images.map((_, idx) => (
                        <button key={idx} onClick={() => setActiveImageIndex(idx)} className="w-1.5 h-1.5 rounded-full transition-colors"
                          style={{ backgroundColor: idx === activeImageIndex ? primaryColor : 'rgba(0,0,0,0.2)' }} />
                      ))}
                    </div>
                  </>
                )}
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <span className="material-symbols-outlined text-5xl text-[#bbcbb9]">image</span>
              </div>
            )}
          </div>

          {/* RIGHT — details */}
          <div className="flex flex-col justify-between p-4 sm:w-1/2 sm:border-l" style={{ borderColor: `${brandColors.secondary}40` || '#e5e7eb' }}>
            <div>
              <h3 className="font-semibold text-base" style={{ color: fontColor, fontFamily: headingFont }}>{product.name}</h3>
              {product.description && <p className="text-xs mt-1" style={{ color: fontBodyColor, fontFamily: bodyFont }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.description) }} />}
              <>
              <div className="mt-3 flex items-center gap-2">
                {(rent.rentOnly || rentMode)
                  ? <span className="text-xl font-bold" style={{ color: primaryColor }}>{rent.fromLabel}</span>
                  : <span className="text-xl font-bold" style={{ color: primaryColor }}>₹{selectedPrice.toFixed(2)}</span>}
                {discount > 0 && !rent.rentOnly && !rentMode && (
                  <>
                    <span className="text-sm line-through opacity-60" style={{ color: fontBodyColor }}>₹{selectedOriginalPrice.toFixed(2)}</span>
                    <span className="text-xs font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: `${primaryColor}20`, color: primaryColor }}>{Math.round(discount)}% OFF</span>
                  </>
                )}
              </div>
              {product.variations && product.variations.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium uppercase tracking-wider mb-1" style={{ color: fontBodyColor, fontFamily: bodyFont }}>{product.variations[0]?.name || 'Options'}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {product.variations.map((v) => {
                      const vOOS = v.sizes?.every(s => isSizeOutOfStock(s.id));
                      return (
                        <button key={v.id} onClick={() => handleVariationSelect(v)}
                          className="flex items-center gap-1 pl-1 pr-2 py-1 text-xs rounded-full transition-colors border-2 bg-transparent"
                          style={vOOS ? { borderColor: '#e5e7eb', color: '#bbb', textDecoration: 'line-through' } : selectedVariation?.id === v.id ? { borderColor: primaryColor, color: primaryColor } : { borderColor: secondaryColor, color: fontBodyColor }}>
                          {(() => {
                            const swatchImg = (v.imageIndex !== undefined && v.imageIndex !== null) ? images[v.imageIndex] : v.image?.url;
                            return swatchImg ? <img src={swatchImg} alt={v.name} className="w-8 h-8 rounded-full object-cover flex-shrink-0" /> : null;
                          })()}
                          {v.name}{vOOS ? ' (Out of Stock)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {selectedVariation?.sizes?.length > 0 && (
                <div className="mt-3">
                  {/* This picker doubles as the staff selector on service stores: the "sizes" here
                      ARE staff names in that case (see applyPremium() above, which reads them off
                      booking.staffMembers). booking is only ever populated for service products, so
                      its presence is what tells us to say "Staff" instead of "Size". */}
                  <p className="text-xs font-medium uppercase tracking-wider mb-1" style={{ color: fontBodyColor, fontFamily: bodyFont }}>{(booking.staffMembers || []).length > 0 ? 'Staff' : 'Size'}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedVariation.sizes.map((s) => {
                      const sOOS = isSizeOutOfStock(s.id);
                      return (
                        <button key={s.id} onClick={() => !sOOS && setSelectedSize(s)}
                          className="px-2.5 py-1 text-xs rounded-full transition-colors border-2 bg-transparent"
                          style={sOOS ? { borderColor: '#e5e7eb', color: '#bbb', cursor: 'not-allowed', textDecoration: 'line-through' } : selectedSize?.id === s.id ? { borderColor: primaryColor, color: primaryColor } : { borderColor: secondaryColor, color: fontBodyColor }}>
                          {s.label ? s.label : `${s.size}${s.unit ? ' ' + s.unit : ''}`}
                        </button>
                      );
                    })}
                  </div>
                  {!rentMode && !rent.rentOnly && selectedSize && (() => { const n = buyNote(stockInfo, product.id, getSizeStock(selectedSize.id)); return n ? <p className="text-xs mt-1.5 font-semibold" data-testid="buy-low-note" style={{ color: '#b45309' }}>{n}</p> : null; })()}
                </div>
              )}
              {rent.canRent && !rent.rentOnly && !rentMode && rent.fromLabel && <p className="text-xs mt-3" data-testid="modal-rent-hint" style={{ color: fontBodyColor }}>Rent: {rent.fromLabel}</p>}
              {rentMode && <div className="mt-3"><RentalPanel ref={rentPanelRef} product={product} ctx={rentalCtx} variantLabel={variantLabel} variantKey={selectedVariation && selectedSize ? `${selectedVariation.id}:${selectedSize.id}` : ''} primaryColor={primaryColor} fontColor={fontColor} bodyColor={fontBodyColor} onStatus={setRentStatus} /></div>}
              </>
            </div>
            {!rent.canRent && <button onClick={handleAddToCartFromModal} disabled={!selectedVariation || !selectedSize || isSizeOutOfStock(selectedSize?.id)}
              className="w-full mt-4 py-2.5 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: isSizeOutOfStock(selectedSize?.id) ? '#e5e7eb' : buttonColor, color: isSizeOutOfStock(selectedSize?.id) ? '#9ca3af' : buttonLabelColor }}>
              {isSizeOutOfStock(selectedSize?.id) ? 'Out of Stock' : addToCartLabel}
            </button>}
            {rent.canRent && (() => {
              const rentAction = () => { const r = rentPanelRef.current && rentPanelRef.current.submit(); if (r === 'added') { setQuickViewOpen(false); rentalCtx.goToCart && rentalCtx.goToCart(); } };
              const rentDisabled = rentMode && !rentStatus.canSend;
              const rentLabel = rentMode ? 'Add rental to cart' : 'Rent';
              if (rentMode && rentStatus.done) return <button type="button" data-testid="rent-done-btn" onClick={() => setQuickViewOpen(false)} className="w-full mt-4 py-2.5 rounded-lg font-semibold text-sm" style={{ backgroundColor: buttonColor, color: buttonLabelColor }}>Done</button>;
              if (rent.rentOnly) return (
                <button type="button" data-testid="modal-rent-only" onClick={rentAction} disabled={rentDisabled}
                  className="w-full mt-4 py-2.5 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: buttonColor, color: buttonLabelColor }}>{rentLabel}</button>);
              const buyOOS = isSizeOutOfStock(selectedSize?.id);
              return (
                <div className="flex mt-4 rounded-lg overflow-hidden border-2" data-testid="modal-buy-rent-split" style={{ borderColor: primaryColor }}>
                  <button type="button" data-testid="modal-buy" onClick={rentMode ? () => setModalMode('buy') : handleAddToCartFromModal}
                    disabled={!rentMode && (!selectedVariation || !selectedSize || buyOOS)}
                    className="flex-1 py-2.5 font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={rentMode ? { backgroundColor: '#fff', color: primaryColor } : { backgroundColor: buyOOS ? '#e5e7eb' : buttonColor, color: buyOOS ? '#9ca3af' : buttonLabelColor }}>
                    {!rentMode && buyOOS ? 'Out of Stock' : 'Buy'}
                  </button>
                  <button type="button" data-testid="modal-rent" onClick={rentMode ? rentAction : openRentFromModal} disabled={rentDisabled}
                    className="flex-1 py-2.5 font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={rentMode ? { backgroundColor: buttonColor, color: buttonLabelColor } : { backgroundColor: '#fff', color: primaryColor }}>{rentLabel}</button>
                </div>);
            })()}
          </div>
        </div>
        <ProductReviews productId={product.id} />
      </div>
    </div>
  );

  // ── COUPON MODAL ─────────────────────────────────────────────────────────
  // Helper: format expiry as "Ends 23 Oct 5:00 PM" or countdown if < 24h
  const formatExpiry = (end_at) => {
    if (!end_at) return null;
    const end = new Date(end_at);
    const now = new Date();
    const diffMs = end - now;
    if (diffMs <= 0) return null;
    if (diffMs < 60 * 60 * 1000) {
      const mins = Math.floor(diffMs / 60000);
      return { text: `Expires in ${mins}m`, urgent: true };
    }
    if (diffMs < 24 * 60 * 60 * 1000) {
      const hrs = Math.floor(diffMs / 3600000);
      const mins = Math.floor((diffMs % 3600000) / 60000);
      return { text: `Expires in ${hrs}h ${mins}m`, urgent: true };
    }
    return {
      text: `Valid till ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${end.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`,
      urgent: false,
    };
  };

  const couponModal = couponModalOpen && visibleCoupons.length > 0 && (
    <div
      className="fixed inset-0 bg-black/60 z-[300] flex items-end sm:items-center justify-center"
      onClick={() => setCouponModalOpen(false)}
    >
      <div
        className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl overflow-hidden"
        style={{ backgroundColor: brandColors.background || '#fff', maxHeight: '85vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ padding: '16px 16px 10px', borderBottom: `1px solid ${primaryColor}20`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: `${primaryColor}08` }}>
          <div>
            <div style={{ fontWeight: '800', fontSize: '15px', color: primaryColor }}>🏷️ Available Offers</div>
            <div style={{ fontSize: '11px', color: fontBodyColor, marginTop: '2px' }}>Add to cart and apply at checkout</div>
          </div>
          <button onClick={() => setCouponModalOpen(false)} style={{ background: `${primaryColor}15`, border: 'none', cursor: 'pointer', color: primaryColor, fontSize: '18px', lineHeight: 1, padding: '4px 8px', borderRadius: '6px', fontWeight: '700' }}>×</button>
        </div>

        {/* Coupon list */}
        {visibleCoupons.map((c, i) => {
          const discountLabel = c.unit === 'percent' ? `${c.value}% OFF` : `₹${c.value} OFF`;
          const expiry = formatExpiry(c.end_at);
          const usesLeft = c.max_uses != null ? c.max_uses - (c.current_uses || 0) : null;
          const scopeLabel = c.scope === 'category' && c.scope_items?.length
            ? c.scope_items.join(', ')
            : c.scope === 'product' ? 'Selected products only' : null;

          return (
            <div key={c.code} style={{ padding: '14px 16px', borderBottom: i < visibleCoupons.length - 1 ? `1px solid ${primaryColor}15` : 'none' }}>
              {/* Top row: code chip + discount */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ border: `1.5px dashed ${primaryColor}`, borderRadius: '6px', padding: '3px 10px', fontWeight: '800', fontSize: '13px', color: primaryColor, letterSpacing: '0.5px' }}>
                  {c.code}
                </span>
                <span style={{ fontWeight: '800', fontSize: '15px', color: primaryColor }}>{discountLabel}</span>
              </div>

              {/* Offer name */}
              {c.name && c.name !== c.code && (
                <div style={{ fontSize: '12px', fontWeight: '600', color: fontBodyColor, marginBottom: '8px' }}>{c.name}</div>
              )}

              {/* Condition chips */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                {/* Min order */}
                {c.min_order_value > 0 && (
                  <span style={{ fontSize: '10px', background: `${primaryColor}12`, color: primaryColor, border: `1px solid ${primaryColor}30`, borderRadius: '4px', padding: '2px 7px', fontWeight: '600' }}>
                    🛒 Min ₹{c.min_order_value}
                  </span>
                )}

                {/* Mode of shopping */}
                {c.applicable_to && c.applicable_to !== 'both' && (
                  <span style={{ fontSize: '10px', background: `${primaryColor}12`, color: primaryColor, border: `1px solid ${primaryColor}30`, borderRadius: '4px', padding: '2px 7px', fontWeight: '600' }}>
                    {c.applicable_to === 'dine_in' ? `🍽️ ${dineInLabel} only` : '🚚 Delivery only'}
                  </span>
                )}

                {/* Scope / category */}
                {scopeLabel && (
                  <span style={{ fontSize: '10px', background: `${primaryColor}12`, color: primaryColor, border: `1px solid ${primaryColor}30`, borderRadius: '4px', padding: '2px 7px', fontWeight: '600' }}>
                    📂 {scopeLabel}
                  </span>
                )}

                {/* Expiry — urgent uses a warning red tint, normal uses brand tint */}
                {expiry && (
                  <span style={{ fontSize: '10px', background: expiry.urgent ? '#fef2f2' : `${primaryColor}12`, color: expiry.urgent ? '#b91c1c' : primaryColor, border: `1px solid ${expiry.urgent ? '#fca5a5' : `${primaryColor}30`}`, borderRadius: '4px', padding: '2px 7px', fontWeight: '600' }}>
                    ⏰ {expiry.text}
                  </span>
                )}

                {/* Uses remaining — only show if limited AND few left */}
                {usesLeft !== null && usesLeft <= 10 && (
                  <span style={{ fontSize: '10px', background: usesLeft <= 3 ? '#fef2f2' : `${primaryColor}12`, color: usesLeft <= 3 ? '#b91c1c' : primaryColor, border: `1px solid ${usesLeft <= 3 ? '#fca5a5' : `${primaryColor}30`}`, borderRadius: '4px', padding: '2px 7px', fontWeight: '600' }}>
                    🔥 {usesLeft <= 1 ? 'Last 1 use!' : `Only ${usesLeft} left`}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {/* Footer note */}
        <div style={{ padding: '10px 16px 14px', textAlign: 'center', fontSize: '11px', color: fontBodyColor, borderTop: `1px solid ${primaryColor}20`, background: `${primaryColor}08` }}>
          Discount is applied automatically when you enter the code at checkout
        </div>
      </div>
    </div>
  );

  // ── INLINE CARD (zoom OFF) ────────────────────────────────────────────────
  if (!zoomEnabled) {
    return (
      <div ref={cardRef} className="rounded-lg border overflow-hidden flex flex-col" style={{ backgroundColor: brandColors.background || '#FFFFFF', scrollMarginTop: 80, transition: 'box-shadow .3s', boxShadow: highlight ? `0 0 0 3px ${brandColors.primary || '#25D366'}` : undefined }}>
        {couponModal}
        {quickViewModal}
                {/* Image */}
        <div ref={slotRef} className="aspect-square relative overflow-hidden" style={{ backgroundColor: brandColors.background || '#FFFFFF' }}>
          {images.length > 0 ? (
            <>
              {images.map((img, idx) => slotW !== null && first.granted && reached.has(idx) && (
                <ThumbImg key={img.id || idx} src={typeof img === 'string' ? img : img?.url} thumb={wantThumb} alt={product.name}
                  loading={priority && idx === 0 ? "eager" : "lazy"} fetchPriority={priority && idx === 0 ? "high" : undefined} decoding="async" onLoad={() => markLoaded(idx)} onError={() => markLoaded(idx)}
                  className="absolute inset-0 w-full h-full object-contain transition-opacity duration-700"
                  style={{ opacity: idx === activeImageIndex ? 1 : 0 }} />
              ))}
              {discount > 0 && (
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-xs font-bold text-white" style={{ backgroundColor: '#e53935' }}>
                  {Math.round(discount)}% OFF
                </div>
              )}
              {images.length > 1 && (
                <>
                  <button
                    onClick={(e) => { e.stopPropagation(); goToImage(activeImageIndex - 1); }}
                    className="absolute left-1 top-1/2 -translate-y-1/2 bg-black/30 hover:bg-black/50 text-white rounded-full p-0.5 transition-colors"
                  >
                    <span className="material-symbols-outlined text-base">chevron_left</span>
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); goToImage(activeImageIndex + 1); }}
                    className="absolute right-1 top-1/2 -translate-y-1/2 bg-black/30 hover:bg-black/50 text-white rounded-full p-0.5 transition-colors"
                  >
                    <span className="material-symbols-outlined text-base">chevron_right</span>
                  </button>
                  <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1">
                    {images.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={(e) => { e.stopPropagation(); setActiveImageIndex(idx); }}
                        className="w-1.5 h-1.5 rounded-full transition-colors"
                        style={{ backgroundColor: idx === activeImageIndex ? primaryColor : 'rgba(255,255,255,0.7)' }}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <span className="material-symbols-outlined text-4xl text-[#bbcbb9]">image</span>
            </div>
          )}
        </div>

        <div className="p-3 flex-1 flex flex-col gap-2">
          {/* Name + description */}
          <div>
            <h4 className="font-semibold text-sm" style={{ color: fontColor, fontFamily: headingFont }}>{product.name}</h4>
            {product.description && (
              <p className="text-xs mt-0.5 line-clamp-2" style={{ color: fontBodyColor, fontFamily: bodyFont }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.description) }} />
            )}
            <div className="mt-1"><ReviewsLink productId={product.id} onOpen={() => setQuickViewOpen(true)} /></div>
          </div>

          {/* Variation selector */}
          {product.variations && product.variations.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {product.variations.map((v) => {
                const swatchImg = (v.imageIndex !== undefined && v.imageIndex !== null) ? images[v.imageIndex] : null;
                return (
                  <button key={v.id} onClick={() => handleVariationSelect(v)}
                    className="flex items-center gap-1 px-2 py-0.5 text-xs rounded-full border-2 transition-all"
                    style={selectedVariation?.id === v.id ? { borderColor: primaryColor, backgroundColor: `${primaryColor}15`, color: primaryColor } : { borderColor: secondaryColor, color: fontBodyColor }}>
                    {swatchImg && <img src={swatchImg} alt={v.name} className="w-4 h-4 rounded-full object-cover" />}
                    {v.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Size selector */}
          {selectedVariation?.sizes?.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {selectedVariation.sizes.map((s) => {
                const sOutOfStock = isSizeOutOfStock(s.id);
                return (
                  <button key={s.id} onClick={() => !sOutOfStock && setSelectedSize(s)}
                    className="px-2.5 py-1 text-xs rounded-full border-2 transition-all font-medium"
                    style={sOutOfStock ? { borderColor: '#e5e7eb', color: '#aaa', cursor: 'not-allowed', textDecoration: 'line-through' } : selectedSize?.id === s.id
                      ? { borderColor: primaryColor, backgroundColor: primaryColor, color: buttonLabelColor }
                      : { borderColor: secondaryColor, color: fontBodyColor }}>
                    {s.label ? s.label : `${s.size}${s.unit ? ' ' + s.unit : ''}`}
                  </button>
                );
              })}
            </div>
          )}
          {!rentMode && !rent.rentOnly && selectedSize && (() => { const n = buyNote(stockInfo, product.id, getSizeStock(selectedSize.id)); return n ? <p className="text-xs font-semibold" data-testid="buy-low-note-card" style={{ color: '#b45309' }}>{n}</p> : null; })()}

          {/* Coupon banner */}
          {bestCouponLabel && (
            <button
              onClick={e => { e.stopPropagation(); setCouponModalOpen(true); }}
              style={{
                display: 'flex', alignItems: 'center', gap: '4px',
                background: `${primaryColor}12`, border: `1px dashed ${primaryColor}`,
                borderRadius: '6px', padding: '3px 8px', cursor: 'pointer', width: '100%',
                textAlign: 'left',
              }}
            >
              <span style={{ fontSize: '11px' }}>🏷️</span>
              <span style={{ fontSize: '11px', fontWeight: '700', color: primaryColor, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bestCouponLabel}</span>
              {visibleCoupons.length > 1 && (
                <span style={{ fontSize: '10px', color: primaryColor, fontWeight: '600', flexShrink: 0 }}>+{visibleCoupons.length - 1} more</span>
              )}
            </button>
          )}

          {/* Qty + Price row */}
          <div className="flex items-center justify-between mt-1">
            <div className="flex items-center gap-2">
              <button onClick={() => setQuantity(q => Math.max(1, q - 1))}
                className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-base border-2 transition-colors"
                style={{ borderColor: primaryColor, color: primaryColor }}>−</button>
              <span className="text-sm font-semibold w-5 text-center" style={{ color: fontColor }}>{quantity}</span>
              <button onClick={() => setQuantity(q => q + 1)}
                className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-base border-2 transition-colors"
                style={{ borderColor: primaryColor, color: primaryColor }}>+</button>
            </div>
            <div className="text-right">
              {rent.rentOnly
                ? <span className="text-base font-bold" style={{ color: primaryColor }}>{rent.fromLabel}</span>
                : <span className="text-base font-bold" style={{ color: primaryColor }}>₹{cardPrice.toFixed(0)}</span>}
              {discount > 0 && !rent.rentOnly && (
                <span className="text-xs line-through ml-1 opacity-60" style={{ color: fontBodyColor }}>₹{cardOriginalPrice.toFixed(0)}</span>
              )}
            </div>
          </div>

          {/* Add to Cart button */}
          {!rent.canRent && <button onClick={isSizeOutOfStock(selectedSize?.id) ? undefined : handleAddToCart}
            disabled={isSizeOutOfStock(selectedSize?.id)}
            className="w-full py-2 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90 flex items-center justify-center gap-1 disabled:opacity-60"
            style={{ backgroundColor: isSizeOutOfStock(selectedSize?.id) ? '#e5e7eb' : buttonColor, color: isSizeOutOfStock(selectedSize?.id) ? '#9ca3af' : buttonLabelColor, cursor: isSizeOutOfStock(selectedSize?.id) ? 'not-allowed' : 'pointer' }}>
            {!isSizeOutOfStock(selectedSize?.id) && <span className="material-symbols-outlined text-base">shopping_cart</span>}
            {isSizeOutOfStock(selectedSize?.id) ? 'Out of Stock' : `${addToCartLabel} (${quantity})`}
          </button>}
          {rentButton}
        </div>
      </div>
    );
  }

  // ── ZOOM CARD (zoom ON) ───────────────────────────────────────────────────
  return (
    <div ref={cardRef} className="rounded-lg border overflow-hidden hover:shadow-md transition-shadow flex flex-col relative" style={{ backgroundColor: brandColors.background || '#FFFFFF', scrollMarginTop: 80, transition: 'box-shadow .3s', boxShadow: highlight ? `0 0 0 3px ${brandColors.primary || '#25D366'}` : undefined }}>

      <div
        ref={slotRef}
        className={`aspect-square relative overflow-hidden ${images.length > 0 ? 'cursor-zoom-in' : ''}`}
        style={{ backgroundColor: brandColors.background || '#FFFFFF' }}
        onClick={handleCardImageClick}
      >
        {isProductOutOfStock && !rent.canRent && (
          <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full text-xs font-bold text-white" style={{ backgroundColor: '#dc2626' }}>Out of Stock</div>
        )}
        {images.length > 0 ? (
          <>
            {images.map((img, idx) => slotW !== null && first.granted && reached.has(idx) && (
              <ThumbImg key={img.id || idx} src={typeof img === 'string' ? img : img?.url} thumb={wantThumb} alt={product.name}
                loading={priority && idx === 0 ? "eager" : "lazy"} fetchPriority={priority && idx === 0 ? "high" : undefined} decoding="async" onLoad={() => markLoaded(idx)} onError={() => markLoaded(idx)}
                className="absolute inset-0 w-full h-full object-contain transition-opacity duration-700"
                style={{ opacity: idx === activeImageIndex ? 1 : 0 }} />
            ))}
            <div className="absolute top-1.5 right-1.5 bg-black/40 text-white rounded-full p-1 flex items-center justify-center">
              <span className="material-symbols-outlined text-sm leading-none">zoom_in</span>
            </div>
            {images.length > 1 && (
              <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1">
                {images.map((_, idx) => (
                  <span key={idx} className="w-1.5 h-1.5 rounded-full transition-colors"
                    style={{ backgroundColor: idx === activeImageIndex ? primaryColor : 'rgba(255,255,255,0.7)' }} />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="material-symbols-outlined text-4xl text-[#bbcbb9]">image</span>
          </div>
        )}
      </div>

      {quickViewModal}
      {couponModal}
      
      <div className="p-3 flex-1 flex flex-col">
        <h4 className="font-semibold text-sm line-clamp-2" style={{ color: fontColor, fontFamily: headingFont }}>{product.name}</h4>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          {rent.rentOnly
            ? <span className="text-base font-bold" style={{ color: primaryColor }}>{rent.fromLabel}</span>
            : <span className="text-base font-bold" style={{ color: primaryColor }}>₹{cardPrice.toFixed(2)}</span>}
          {discount > 0 && !rent.rentOnly && (
            <>
              <span className="text-xs line-through opacity-60" style={{ color: fontBodyColor }}>₹{cardOriginalPrice.toFixed(2)}</span>
              <span className="text-[10px] font-bold px-1 py-0.5 rounded whitespace-nowrap" style={{ backgroundColor: `${primaryColor}20`, color: primaryColor }}>{Math.round(discount)}% OFF</span>
            </>
          )}
        </div>
        {/* Coupon banner — only if applicable coupons exist */}
        {bestCouponLabel && (
          <button
            onClick={e => { e.stopPropagation(); setCouponModalOpen(true); }}
            style={{
              marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px',
              background: `${primaryColor}12`, border: `1px dashed ${primaryColor}`,
              borderRadius: '6px', padding: '3px 8px', cursor: 'pointer', width: '100%',
              textAlign: 'left',
            }}
          >
            <span style={{ fontSize: '11px' }}>🏷️</span>
            <span style={{ fontSize: '11px', fontWeight: '700', color: primaryColor, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bestCouponLabel}</span>
            {visibleCoupons.length > 1 && (
              <span style={{ fontSize: '10px', color: primaryColor, fontWeight: '600', flexShrink: 0 }}>+{visibleCoupons.length - 1} more</span>
            )}
          </button>
        )}
        {!rent.canRent && <button onClick={isProductOutOfStock ? undefined : handleAddToCart}
          disabled={isProductOutOfStock}
          className="w-full mt-auto pt-2 py-1.5 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: isProductOutOfStock ? '#e5e7eb' : buttonColor, color: isProductOutOfStock ? '#9ca3af' : buttonLabelColor, marginTop: '0.5rem', cursor: isProductOutOfStock ? 'not-allowed' : 'pointer' }}>
          {isProductOutOfStock ? 'Out of Stock' : hasMultipleOptions ? `${product.variations?.length > 1 ? product.variations.length : product.variations?.[0]?.sizes?.length || ''} Options Available` : addToCartLabel}
        </button>}
        {rentButton}
      </div>
    </div>
  );
};

export default PreviewProductCard;
