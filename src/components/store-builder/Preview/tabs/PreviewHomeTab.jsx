import React, { useState, useEffect, useRef, useMemo } from 'react';
import PreviewBanner from '../components/PreviewBanner';
import PreviewProductCard from '../components/PreviewProductCard';
import { setProductUrl, clearProductUrl, slugify } from '../../../../utils/productSlug';
import { QuickOrderList, SplitCategoryRail, BentoGrid, ShowcaseGrid, MarketplaceGrid, MarketplaceCategoryRow, MarketplaceToolbar, sortProducts } from '../components/ListingLayouts';
import QRScannerModal from '../components/qr/QRScannerModal';

const API = import.meta.env.VITE_API_URL || 'https://api.aapnaestore.com';
// Product cards are built in batches as the shopper scrolls, never all at once.
const PAGE_SIZE = 24;

const PreviewHomeTab = ({
  data,
  onAddToCart,
  device = 'desktop',
  initialProductId = null,
  stockMap = {},
  storeId,
  customerToken,
  isLoggedIn = false,
  storeType = 'product',
}) => {
  const { banner, categories, brand, products, enableProductSearch, settings = {}, cart = {} } = data;
  const dineInLabel = cart.dineInLabel || 'Dine In';
  const brandFonts = brand.fonts || { heading: 'Inter', body: 'Inter' };
  const imgSize = settings.categoryImageSize || 'S';
  const imgShape = settings.categoryImageShape || 'circle';
  const imgSizeClass = imgSize === 'L' ? 'w-[72px] h-[72px]' : imgSize === 'M' ? 'w-16 h-16' : 'w-12 h-12';
  const imgShapeClass = imgShape === 'circle' ? 'rounded-full' : 'rounded-lg';
  // Product-list layout chosen by the tenant. Layouts that are not built yet, and service
  // stores (they book slots, not cart rows), keep the Classic layout.
  const BUILT_LAYOUTS = ['quickorder', 'split', 'bento', 'showcase', 'marketplace'];
  const listingLayout = (storeType !== 'service' && BUILT_LAYOUTS.includes(settings.listingLayout)) ? settings.listingLayout : 'classic';
  const categoryNameByProduct = useMemo(() => {
    const m = new Map();
    (categories || []).forEach((c) => (c.products || []).forEach((p) => m.set(String(p.id), c.name)));
    return m;
  }, [categories]);
  const [selectedCategoryRaw, setSelectedCategory] = useState('all');
  // Owner can hide categories in Step 2 (small catalogue: the bar only wastes screen space).
  const catsShown = settings.showCategories !== false;
  const selectedCategory = catsShown ? selectedCategoryRaw : 'all';
  // Category deep links: /category/<name-slug>. Crawlers get a real page for each
  // category from the server; here a visitor opening that URL lands on the same
  // category, and picking a category keeps the address bar in step.
  const deepLinkedRef = useRef(false);
  useEffect(() => {
    if (deepLinkedRef.current || !(categories || []).length) return;
    try {
      const m = window.location.pathname.match(/^\/category\/([^/?#]+)/);
      if (!m) { deepLinkedRef.current = true; return; }
      const slug = decodeURIComponent(m[1]).replace(/\/+$/, '');
      const hit = (categories || []).find((c) => slugify(c.name || '') === slug);
      deepLinkedRef.current = true;
      if (hit) setSelectedCategory(hit.id);
    } catch (e) { deepLinkedRef.current = true; }
  }, [categories]);
  const selectCategory = (id) => {
    setSelectedCategory(id);
    try {
      if (window.location.pathname.startsWith('/product/')) return;
      const cat = id === 'all' ? null : (categories || []).find((c) => c.id === id);
      const slug = cat ? slugify(cat.name || '') : '';
      const target = slug ? `/category/${slug}` : '/';
      if (window.location.pathname !== target) {
        window.history.replaceState(window.history.state, '', target + window.location.search);
      }
    } catch (e) { /* address bar is cosmetic */ }
  };
  const [sortBy, setSortBy] = useState('recommended');
  const [searchQuery, setSearchQuery] = useState('');
  const [qrActive, setQrActive] = useState(false);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [allCoupons, setAllCoupons] = useState([]);

  useEffect(() => {
    if (!storeId) return;
    fetch(`${API}/api/qr/status/${storeId}`)
      .then(r => r.json())
      .then(d => setQrActive(d.active || false))
      .catch(() => {});
  }, [storeId]);

  // Fetch active coupons; re-fetch every 3 minutes so expired ones drop off
  useEffect(() => {
    if (!storeId) return;
    // The server only lists coupons to logged-in customers, so don't ask (and fill the console with 401s) before login.
    if (!customerToken) { setAllCoupons([]); return; }
    const fetchCoupons = () => {
      fetch(`${API}/api/store/${storeId}/coupons/available`, { headers: { Authorization: `Bearer ${customerToken}` } })
        .then(r => r.json())
        .then(d => { if (d.success) setAllCoupons(d.coupons || []); })
        .catch(() => {});
    };
    fetchCoupons();
    const intervalId = setInterval(fetchCoupons, 3 * 60 * 1000); // every 3 min
    return () => clearInterval(intervalId);
  }, [storeId, customerToken]);

  // Returns coupons applicable to a product (by product id + its category name)
  // NOTE: scope_items for category-scoped coupons stores category NAMES (e.g. "Bottoms"),
  // not numeric IDs — matching must be done by cat.name
  const getCouponsForProduct = (product) => {
    const pid = String(product.id);
    // Find this product's category name from the categories tree
    // Use `categories` directly (from data destructure at top) to avoid TDZ issue
    let catName = null;
    for (const cat of (categories || [])) {
      if ((cat.products || []).some(p => String(p.id) === pid)) {
        catName = cat.name;
        break;
      }
    }
    const now = Date.now();
    return allCoupons.filter(c => {
      // Client-side expiry guard: drop coupons that expired since last fetch
      if (c.end_at && new Date(c.end_at).getTime() < now) return false;
      if (c.scope === 'all') return true;
      if (c.scope === 'category' && c.scope_items?.length) {
        // scope_items holds category name strings
        return catName !== null && c.scope_items.includes(catName);
      }
      if (c.scope === 'category' && !c.scope_items?.length) return true;
      if (c.scope === 'product' && c.scope_items?.length) {
        const scopePids = c.scope_items.map(k => String(k).split(':')[0]);
        return scopePids.includes(pid);
      }
      return false;
    });
  };

  const allProducts = products || [];
  const allCategories = categories || [];
  const searchEnabled = enableProductSearch !== false;

  const trimmedQuery = searchQuery.trim();
  const isSearching = searchEnabled && trimmedQuery.length > 0;

  const gridColsClass = {
    mobile: 'grid-cols-2',
    tablet: 'grid-cols-2',
    desktop: 'grid-cols-3',
  }[device] || 'grid-cols-2 sm:grid-cols-3';

  const getSearchResults = () => {
    const words = trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return allProducts;
    return allProducts.filter((product) => {
      const haystack = `${product.name || ''} ${product.description || ''}`.toLowerCase();
      return words.some((word) => haystack.includes(word));
    });
  };

  const getFilteredProducts = () => {
    if (isSearching) return getSearchResults();
    if (selectedCategory === 'all') return allProducts;
    const category = allCategories.find(c => c.id === selectedCategory);
    if (category) return category.products || [];
    return [];
  };

  const filteredProducts = listingLayout === 'marketplace' ? sortProducts(getFilteredProducts(), sortBy) : getFilteredProducts();
  const hasProducts = allProducts.length > 0;

  // ---- Scroll-loading: only build the cards the shopper can reach ----
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef(null);
  const canObserve = typeof IntersectionObserver !== 'undefined';
  const totalFiltered = filteredProducts.length;

  // New category or new search starts again from the first batch
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [selectedCategory, trimmedQuery]);

  // A shared product link must always have its card on the page, so open enough batches to include it
  useEffect(() => {
    if (initialProductId === null || initialProductId === undefined) return;
    const idx = filteredProducts.findIndex(pr => String(pr.id) === String(initialProductId));
    if (idx >= 0) setVisibleCount(c => (idx < c ? c : Math.ceil((idx + 1) / PAGE_SIZE) * PAGE_SIZE));
  }, [initialProductId, totalFiltered]);

  // Load the next batch when the end marker comes near the screen (re-armed after every batch)
  useEffect(() => {
    if (!canObserve || visibleCount >= totalFiltered) return;
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some(e => e.isIntersecting)) setVisibleCount(c => c + PAGE_SIZE);
    }, { rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [visibleCount, totalFiltered, canObserve]);

  // Browsers without IntersectionObserver keep the old behaviour (everything)
  const shownProducts = canObserve ? filteredProducts.slice(0, visibleCount) : filteredProducts;
  const hasMore = canObserve && visibleCount < totalFiltered;

  // The search + category bar stays pinned under the header while the products scroll beneath it.
  // Its height is shared (CSS variable) so other sticky parts can sit just below it.
  const barRef = useRef(null);
  const [barH, setBarH] = useState(0);
  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setBarH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchQuery(value);
    if (value.trim().length > 0) selectCategory('all');
  };

  const clearSearch = () => setSearchQuery('');

  return (
    <div className="p-4 max-w-7xl mx-auto" style={{ '--home-bar-h': `${barH}px` }}>
      {/* For service stores, only show banner if an image was actually uploaded */}
      {!(storeType === 'service' && !banner.image && (!banner.images || banner.images.length === 0)) && (
        <PreviewBanner
          image={banner.image}
          images={banner.images}
          tagline={banner.tagline}
          subtitle={banner.subtitle}
          cta={banner.cta}
          height={banner.height}
          bgColor={banner.bgColor}
          showText={false}
          showCta={false}
          textAlignment={banner.textAlignment}
          textColor={banner.textColor}
          textShadow={banner.textShadow !== undefined ? banner.textShadow : true}
          primaryColor={brand.colors.primary}
          device={device}
          fonts={brand.fonts}
        />
      )}


      {showQRScanner && (
        <QRScannerModal
          storeId={storeId}
          primaryColor={brand.colors.primary}
          customerToken={customerToken}
          addToCartLabel={data.addToCartLabel || 'Add to Cart'}
          onAddToCart={(product, quantity) => {
            onAddToCart(product, quantity);
          }}
          onClose={() => setShowQRScanner(false)}
        />
      )}

      <div ref={barRef} className="sticky z-30 -mx-4 px-4" style={{ top: 'var(--store-sticky-top, 0px)', backgroundColor: brand.colors.background || '#FFFFFF' }}>
      {searchEnabled && (
        <div className="pt-3 pb-2">
          <div
            className="relative flex items-center rounded-full border-2 px-4 py-2"
            style={{ borderColor: isSearching ? brand.colors.primary : brand.colors.secondary }}
          >
            <span className="material-symbols-outlined text-lg mr-2" style={{ color: brand.colors.fontBody }}>
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder="Search products..."
              className="flex-1 bg-transparent outline-none text-sm"
              style={{ color: brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter' }}
            />
            {searchQuery.length > 0 && (
              <button
                onClick={clearSearch}
                className="ml-2 opacity-60 hover:opacity-100 transition-opacity"
                style={{ color: brand.colors.fontBody }}
                aria-label="Clear search"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            )}
          </div>
        </div>
      )}

      {catsShown && allCategories.length > 0 && listingLayout !== 'split' && listingLayout !== 'marketplace' && (
        <div className="pt-1 pb-3 border-b border-[#e0e3e6] overflow-x-auto hide-scrollbar">
          <div className="flex gap-3 min-w-max items-center">
            <button
              onClick={() => { selectCategory('all'); clearSearch(); }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full font-medium text-sm transition-colors whitespace-nowrap border-2 hover:opacity-80 flex-shrink-0"
              style={selectedCategory === 'all' && !isSearching
                ? { borderColor: brand.colors.primary, backgroundColor: brand.colors.primary, color: '#fff', fontFamily: brand.fonts?.body || 'Inter' }
                : { borderColor: brand.colors.secondary, backgroundColor: 'transparent', color: brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter' }
              }
            >
              All
            </button>

            {allCategories.map((cat) => {
              const isSelected = selectedCategory === cat.id && !isSearching;
              const hasCatImage = cat.image?.url || cat.image?.preview;

              if (imgSize === 'S') {
                return (
                  <button
                    key={cat.id}
                    onClick={() => { selectCategory(cat.id); clearSearch(); }}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full font-medium text-sm transition-colors whitespace-nowrap border-2 hover:opacity-80 flex-shrink-0"
                    style={isSelected
                      ? { borderColor: brand.colors.primary, backgroundColor: brand.colors.primary, color: '#fff', fontFamily: brand.fonts?.body || 'Inter' }
                      : { borderColor: brand.colors.secondary, backgroundColor: 'transparent', color: brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter' }
                    }
                  >
                    {hasCatImage && (
                      <img src={cat.image.url || cat.image.preview} alt={cat.name} className={`object-cover flex-shrink-0 w-6 h-6 ${imgShapeClass}`} />
                    )}
                    {cat.name}
                  </button>
                );
              }

              if (imgSize === 'M') {
                return (
                  <button
                    key={cat.id}
                    onClick={() => { selectCategory(cat.id); clearSearch(); }}
                    className="flex flex-col items-center gap-1 flex-shrink-0 hover:opacity-80 transition-opacity outline-none focus:outline-none border-0 bg-transparent p-0 appearance-none"
                    style={{ width: '80px' }}
                  >
                    {hasCatImage ? (
                      <img
                        src={cat.image.url || cat.image.preview}
                        alt={cat.name}
                        className={`object-cover w-16 h-16 ${imgShapeClass}`}
                      />
                    ) : (
                      <div
                        className={`w-16 h-16 ${imgShapeClass} border-2 flex items-center justify-center text-xs font-semibold`}
                        style={isSelected
                          ? { borderColor: brand.colors.primary, backgroundColor: brand.colors.primary, color: '#fff' }
                          : { borderColor: brand.colors.secondary, backgroundColor: 'transparent', color: brand.colors.fontBody }
                        }
                      >
                        {cat.name?.charAt(0)}
                      </div>
                    )}
                    <span style={{ color: isSelected ? brand.colors.primary : brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter', fontSize: '11px', fontWeight: '500', textAlign: 'center', lineHeight: '1.2', display: 'block', width: '100%', wordBreak: 'break-word' }}>
                      {cat.name}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={cat.id}
                  onClick={() => { selectCategory(cat.id); clearSearch(); }}
                  className={`relative flex-shrink-0 overflow-hidden hover:opacity-90 transition-opacity border-2 ${imgShapeClass}`}
                  style={{ width: '110px', height: '110px', borderColor: isSelected ? brand.colors.primary : 'transparent' }}
                >
                  {hasCatImage ? (
                    <img src={cat.image.url || cat.image.preview} alt={cat.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full" style={{ backgroundColor: brand.colors.secondary }} />
                  )}
                  <div className="absolute bottom-0 left-0 right-0 flex items-end p-1.5" style={{ background: `linear-gradient(to top, ${brand.colors.secondary}EE 0%, ${brand.colors.secondary}22 60%, transparent 100%)`, height: '35%' }}>
                    <span className="text-xs font-semibold leading-tight text-center w-full drop-shadow" style={{ color: isSelected ? brand.colors.primary : brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter', textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}>{cat.name}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {catsShown && listingLayout === 'marketplace' && allCategories.length > 0 && (
        <MarketplaceCategoryRow
          categories={allCategories}
          selectedCategory={selectedCategory}
          onSelect={(id) => { selectCategory(id); clearSearch(); }}
          brand={brand}
          device={device}
          imgShape={imgShape}
          isSearching={isSearching}
          totalCount={allProducts.length}
        />
      )}
      </div>

      {!hasProducts ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <span className="material-symbols-outlined text-5xl text-[#bbcbb9] mb-3">inventory_2</span>
          <p className="text-sm font-medium" style={{ color: brand.colors.fontBody, fontFamily: brandFonts.body }}>No products yet</p>
        </div>
      ) : (() => {
        const emptyState = (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <span className="material-symbols-outlined text-5xl text-[#bbcbb9] mb-3">search_off</span>
            <p className="text-sm font-medium" style={{ color: brand.colors.fontBody, fontFamily: brandFonts.body }}>
              {isSearching ? `No results for "${trimmedQuery}"` : 'No products in this category'}
            </p>
          </div>
        );
        const loadMore = hasMore && (
          <div ref={sentinelRef} className="flex justify-center py-6" aria-hidden="true">
            <span className="material-symbols-outlined animate-spin opacity-50" style={{ color: brand.colors.fontBody }}>progress_activity</span>
          </div>
        );
        const cards = (colsClass) => (
          <div className={`grid ${colsClass} gap-3`}>
            {shownProducts.map((product, cardIdx) => (
              <PreviewProductCard
                key={product.id}
                product={product}
                priority={cardIdx < 2}
                cardIndex={cardIdx}
                onAddToCart={onAddToCart}
                brandColors={brand.colors}
                brandFonts={brandFonts}
                zoomEnabled={data.settings?.enableImageZoom !== false}
                autoSlide={settings.autoSlideProductImages || false}
                addToCartLabel={data.addToCartLabel || 'Add to Cart'}
                stockMap={stockMap}
                autoOpen={initialProductId !== null && String(product.id) === String(initialProductId)}
                applicableCoupons={getCouponsForProduct(product)}
                dineInLabel={dineInLabel}
                booking={data.booking || {}}
              />
            ))}
          </div>
        );

        if (listingLayout === 'quickorder') {
          return filteredProducts.length === 0 ? emptyState : (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold" style={{ color: brand.colors.fontHeader || '#191C1E', fontFamily: brandFonts.body }}>
                  {totalFiltered} product{totalFiltered === 1 ? '' : 's'}
                </span>
              </div>
              <QuickOrderList
                products={shownProducts}
                categoryNameOf={(p) => categoryNameByProduct.get(String(p.id))}
                brandColors={brand.colors}
                brandFonts={brandFonts}
                device={device}
                onAddToCart={onAddToCart}
                stockMap={stockMap}
                addToCartLabel={data.addToCartLabel || 'Add to Cart'}
                zoomEnabled={data.settings?.enableImageZoom !== false}
                initialProductId={initialProductId}
                getCoupons={getCouponsForProduct}
                autoSlide={settings.autoSlideProductImages || false}
                onProductOpen={setProductUrl}
                onProductClose={clearProductUrl}
              />
              {loadMore}
            </>
          );
        }

        if (listingLayout === 'marketplace') {
          const mTitle = isSearching ? 'Search results'
            : selectedCategory === 'all' ? 'All Products'
            : (allCategories.find((c) => c.id === selectedCategory)?.name || 'Products');
          return (
            <>
              <MarketplaceToolbar title={mTitle} count={totalFiltered} sortBy={sortBy} onSort={setSortBy} brand={{ ...brand, fonts: brandFonts }} />
              {filteredProducts.length === 0 ? emptyState : (
                <>
                  <MarketplaceGrid
                    products={shownProducts}
                    brandColors={brand.colors}
                    brandFonts={brandFonts}
                    device={device}
                    onAddToCart={onAddToCart}
                    stockMap={stockMap}
                    addToCartLabel={data.addToCartLabel || 'Add to Cart'}
                    zoomEnabled={data.settings?.enableImageZoom !== false}
                    initialProductId={initialProductId}
                    getCoupons={getCouponsForProduct}
                    autoSlide={settings.autoSlideProductImages || false}
                    onProductOpen={setProductUrl}
                    onProductClose={clearProductUrl}
                  />
                  {loadMore}
                </>
              )}
            </>
          );
        }

        if (listingLayout === 'bento') {
          return filteredProducts.length === 0 ? emptyState : (
            <>
              <BentoGrid
                products={shownProducts}
                brandColors={brand.colors}
                brandFonts={brandFonts}
                device={device}
                onAddToCart={onAddToCart}
                stockMap={stockMap}
                addToCartLabel={data.addToCartLabel || 'Add to Cart'}
                zoomEnabled={data.settings?.enableImageZoom !== false}
                initialProductId={initialProductId}
                getCoupons={getCouponsForProduct}
                autoSlide={settings.autoSlideProductImages || false}
                onProductOpen={setProductUrl}
                onProductClose={clearProductUrl}
              />
              {loadMore}
            </>
          );
        }

        if (listingLayout === 'showcase') {
          return filteredProducts.length === 0 ? emptyState : (
            <>
              <ShowcaseGrid
                products={shownProducts}
                brandColors={brand.colors}
                brandFonts={brandFonts}
                device={device}
                onAddToCart={onAddToCart}
                stockMap={stockMap}
                addToCartLabel={data.addToCartLabel || 'Add to Cart'}
                initialProductId={initialProductId}
                getCoupons={getCouponsForProduct}
                autoSlide={settings.autoSlideProductImages || false}
                onProductOpen={setProductUrl}
                onProductClose={clearProductUrl}
              />
              {loadMore}
            </>
          );
        }

        if (listingLayout === 'split') {
          const heading = isSearching ? 'Search results'
            : selectedCategory === 'all' ? 'All Products'
            : (allCategories.find((c) => c.id === selectedCategory)?.name || 'Products');
          const splitCols = { mobile: 'grid-cols-1', tablet: 'grid-cols-2', desktop: 'grid-cols-3' }[device] || 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
          return (
            <div className="flex gap-3 items-start">
              {catsShown && <SplitCategoryRail
                categories={allCategories}
                selectedCategory={selectedCategory}
                onSelect={(id) => { selectCategory(id); clearSearch(); }}
                totalCount={allProducts.length}
                isSearching={isSearching}
                brand={brand}
                device={device}
                imgShape={imgShape}
              />}
              <section className="flex-1 min-w-0" aria-label="Products">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold" style={{ color: brand.colors.fontHeader || '#191C1E', fontFamily: brandFonts.heading }}>{heading}</h3>
                  <span className="text-[11px]" style={{ color: brand.colors.fontBody, fontFamily: brandFonts.body }}>
                    Showing {Math.min(shownProducts.length, totalFiltered)} of {totalFiltered}
                  </span>
                </div>
                {filteredProducts.length === 0 ? emptyState : (<>{cards(splitCols)}{loadMore}</>)}
              </section>
            </div>
          );
        }

        // Classic
        return filteredProducts.length === 0 ? emptyState : (<>{cards(gridColsClass)}{loadMore}</>);
      })()}
    </div>
  );
};

export default PreviewHomeTab;
