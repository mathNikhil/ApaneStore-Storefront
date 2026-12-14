import React, { useState, useEffect, useRef } from 'react';
import PreviewBanner from '../components/PreviewBanner';
import PreviewProductCard from '../components/PreviewProductCard';
import { QuickOrderList, SplitCategoryRail, BentoGrid, MarketplaceGrid, MarketplaceCategoryRow, MarketplaceToolbar, sortProducts } from '../components/ListingLayouts';

const PreviewHomeTab = ({ data, onAddToCart, device = 'desktop' }) => {
  const { banner, categories, brand, products, enableProductSearch, settings = {} } = data;
  const brandFonts = brand.fonts || { heading: 'Inter', body: 'Inter' };
  const imgSize = settings.categoryImageSize || 'S';
  const imgShape = settings.categoryImageShape || 'circle';
  const imgSizeClass = imgSize === 'L' ? 'w-[72px] h-[72px]' : imgSize === 'M' ? 'w-16 h-16' : 'w-12 h-12';
  const imgShapeClass = imgShape === 'circle' ? 'rounded-full' : 'rounded-lg';
  // Layouts built so far; anything else (and service stores) stays Classic.
  const BUILT_LAYOUTS = ['quickorder', 'split', 'bento', 'marketplace'];
  const listingLayout = (data.storeType !== 'service' && BUILT_LAYOUTS.includes(settings.listingLayout)) ? settings.listingLayout : 'classic';
  const PREVIEW_CAP = 60; // builder preview shows a sample only
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState('recommended');
  const [searchQuery, setSearchQuery] = useState('');

  const allProducts = products || [];
  const categoryNameByProduct = React.useMemo(() => {
    const m = new Map();
    (categories || []).forEach((c) => (c.products || []).forEach((p) => m.set(String(p.id), c.name)));
    return m;
  }, [categories]);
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
    if (value.trim().length > 0) {
      setSelectedCategory('all');
    }
  };

  const clearSearch = () => setSearchQuery('');

  return (
    <div className="p-4 max-w-7xl mx-auto" style={{ '--home-bar-h': `${barH}px` }}>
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

      <div ref={barRef} className="sticky z-30 -mx-4 px-4" style={{ top: 'var(--store-sticky-top, 0px)', backgroundColor: brand.colors.background || '#FFFFFF' }}>
      {searchEnabled && (
        <div className="pt-3 pb-2">
          <div
            className="relative flex items-center rounded-full border-2 px-4 py-2"
            style={{ borderColor: isSearching ? brand.colors.primary : brand.colors.secondary }}
          >
            <span className="material-symbols-outlined text-lg mr-2" style={{ color: brand.colors.fontBody}}>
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
                style={{ color: brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter' }}
                aria-label="Clear search"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            )}
          </div>
        </div>
      )}

      {allCategories.length > 0 && listingLayout !== 'split' && listingLayout !== 'marketplace' && (
        <div className="pt-1 pb-3 border-b border-[#e0e3e6] overflow-x-auto hide-scrollbar">
          <div className="flex gap-3 min-w-max items-center">
            <button
              onClick={() => { setSelectedCategory('all'); clearSearch(); }}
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
                    onClick={() => { setSelectedCategory(cat.id); clearSearch(); }}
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
                    onClick={() => { setSelectedCategory(cat.id); clearSearch(); }}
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
                  onClick={() => { setSelectedCategory(cat.id); clearSearch(); }}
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
      {listingLayout === 'marketplace' && allCategories.length > 0 && (
        <MarketplaceCategoryRow
          categories={allCategories}
          selectedCategory={selectedCategory}
          onSelect={(id) => { setSelectedCategory(id); clearSearch(); }}
          brand={brand}
          device={device}
          imgShape={imgShape}
          isSearching={isSearching}
          totalCount={allProducts.length}
        />
      )}
      </div>

      {!hasProducts ? (
        <div className="text-center py-12" style={{ color: brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter' }}>
          <span className="material-symbols-outlined text-6xl block mb-4 opacity-30">storefront</span>
          <p>No products added yet. Add some products to see preview.</p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="text-center py-10" style={{ color: brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter' }}>
          {isSearching ? (
            <>
              <span className="material-symbols-outlined text-5xl block mb-3 opacity-30">search_off</span>
              <p>No products found for "{trimmedQuery}"</p>
            </>
          ) : (
            <p>No products in this category</p>
          )}
        </div>
      ) : (() => {
        const shown = filteredProducts.slice(0, PREVIEW_CAP);
        const capNote = filteredProducts.length > PREVIEW_CAP && (
          <p className="text-center text-xs py-4 opacity-60" style={{ color: brand.colors.fontBody, fontFamily: brand.fonts?.body || 'Inter' }}>
            Preview shows the first {PREVIEW_CAP} of {filteredProducts.length}. Your live store loads all of them as customers scroll.
          </p>
        );
        const cards = (cols) => (
          <div className={`grid ${cols} gap-4`}>
            {shown.map((product) => (
              <PreviewProductCard
                key={product.id}
                product={product}
                brandColors={brand.colors}
                brandFonts={brand.fonts}
                onAddToCart={onAddToCart}
                autoSlide={settings?.autoSlideProductImages || false}
                addToCartLabel={data?.addToCartLabel || 'Add to Cart'}
                rentalOn={data?.storeType === 'rental' && !!data?.rental?.enabled}
              />
            ))}
          </div>
        );
        if (listingLayout === 'quickorder') {
          return (
            <>
              <QuickOrderList
                products={shown}
                categoryNameOf={(p) => categoryNameByProduct.get(String(p.id))}
                brandColors={brand.colors}
                brandFonts={brand.fonts || brandFonts}
                device={device}
                onAddToCart={onAddToCart}
                addToCartLabel={data?.addToCartLabel || 'Add to Cart'}
                zoomEnabled={settings?.enableImageZoom !== false}
                autoSlide={settings?.autoSlideProductImages || false}
              />
              {capNote}
            </>
          );
        }
        if (listingLayout === 'marketplace') {
          const mTitle = isSearching ? 'Search results'
            : selectedCategory === 'all' ? 'All Products'
            : (allCategories.find((c) => c.id === selectedCategory)?.name || 'Products');
          return (
            <>
              <MarketplaceToolbar title={mTitle} count={filteredProducts.length} sortBy={sortBy} onSort={setSortBy} brand={brand} />
              <MarketplaceGrid
                products={shown}
                brandColors={brand.colors}
                brandFonts={brand.fonts || brandFonts}
                device={device}
                onAddToCart={onAddToCart}
                addToCartLabel={data?.addToCartLabel || 'Add to Cart'}
                zoomEnabled={settings?.enableImageZoom !== false}
                autoSlide={settings?.autoSlideProductImages || false}
              />
              {capNote}
            </>
          );
        }
        if (listingLayout === 'bento') {
          return (
            <>
              <BentoGrid
                products={shown}
                brandColors={brand.colors}
                brandFonts={brand.fonts || brandFonts}
                device={device}
                onAddToCart={onAddToCart}
                addToCartLabel={data?.addToCartLabel || 'Add to Cart'}
                zoomEnabled={settings?.enableImageZoom !== false}
                autoSlide={settings?.autoSlideProductImages || false}
              />
              {capNote}
            </>
          );
        }
        if (listingLayout === 'split') {
          const splitCols = { mobile: 'grid-cols-1', tablet: 'grid-cols-2', desktop: 'grid-cols-3' }[device] || 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
          return (
            <div className="flex gap-3 items-start">
              <SplitCategoryRail
                categories={allCategories}
                selectedCategory={selectedCategory}
                onSelect={(id) => { setSelectedCategory(id); clearSearch(); }}
                totalCount={allProducts.length}
                isSearching={isSearching}
                brand={brand}
                device={device}
                imgShape={imgShape}
              />
              <section className="flex-1 min-w-0">{cards(splitCols)}{capNote}</section>
            </div>
          );
        }
        return <>{cards(gridColsClass)}{capNote}</>;
      })()}
    </div>
  );
};

export default PreviewHomeTab;
