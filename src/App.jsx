import React, { useState, useEffect } from 'react';
import StorefrontApp from './components/store-builder/Preview/StorefrontApp';
import { publicStoreAPI, API_BASE_URL } from './services/api';
import { parseProductIdFromPath } from './utils/productSlug';
import StaffCounter from './components/store-builder/Preview/StaffCounter';
import { parseProfileSlug } from './utils/profilePages';

const mapConfigToBuilderData = (config) => ({
  ...config,
  brand: {
    brandName: config?.brand?.storeName || '',
    tagline: config?.brand?.tagline || '',
    logo: config?.brand?.logoUrl || null,
    colors: config?.brand?.brandColors || {
      primary: '#25D366',
      secondary: '#E0E3E6',
      background: '#FFFFFF',
      button: '#25D366',
      buttonLabel: '#005523',
      fontHeader: '#191C1E',
      fontBody: '#556067',
    },
    fonts: config?.brand?.fonts || { heading: 'Inter', body: 'Inter' },
    baseFontSize: config?.brand?.baseFontSize || '16px',
    navTabs: config?.brand?.navTabs || null,
  },
  products: {
    ...config?.products,
    addToCartLabel: config?.products?.addToCartLabel || 'Add to Cart',
    textShadow: config?.products?.banner?.textShadow !== undefined
      ? config.products.banner.textShadow : true,
    categoryImageShape: config?.products?.categoryImageShape || 'circle',
    categoryImageSize: config?.products?.categoryImageSize || 'S',
    listingLayout: config?.products?.listingLayout || 'classic',
    autoSlideProductImages: config?.products?.autoSlideProductImages || false,
    enableImageZoom: config?.products?.enableImageZoom !== false,
  },
});

function App() {
  const [status, setStatus] = useState('loading');
  const [store, setStore] = useState(null);
  const [stockMap, setStockMap] = useState({});
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [lookupKey, setLookupKey] = useState(null);
  const [staffLogin, setStaffLogin] = useState(false);
  useEffect(() => {
    if (!lookupKey) return;
    fetch(`${API_BASE_URL}/api/store-admin/staff-login-options?subdomain=${encodeURIComponent(lookupKey)}`)
      .then(r => r.json())
      .then(d => setStaffLogin(!!(d.data && d.data.companyLogin)))
      .catch(() => setStaffLogin(false));
  }, [lookupKey]);

  const initialProductId = parseProductIdFromPath();
  const initialProfilePage = parseProfileSlug();

  // Detect device type based on screen width
  const getDevice = () => {
    const w = window.innerWidth;
    if (w < 640) return 'mobile';
    if (w < 1024) return 'tablet';
    return 'desktop';
  };
  const [device, setDevice] = React.useState(getDevice());

  React.useEffect(() => {
    const handleResize = () => setDevice(getDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const hostname = window.location.hostname;
    const isLocalDev = hostname === 'localhost' || hostname === '127.0.0.1';

    let lookup;
    if (isLocalDev) {
      const params = new URLSearchParams(window.location.search);
      lookup = params.get('store');
    } else if (hostname.endsWith('.aapnaestore.com')) {
      lookup = hostname.split('.')[0];
    } else {
      lookup = hostname;
    }

    if (!lookup) { setStatus('not-found'); return; }
    setLookupKey(lookup);

    (async () => {
      try {
        // ── Step 1: Fast shell — brand/theme/config only, no products ──
        const result = await publicStoreAPI.getBySubdomain(lookup);
        if (!result.success || !result.data) {
          setStatus('not-found');
          return;
        }

        const colors = result.data.config?.brand?.brandColors || {};
        const primary = colors.primary || '#25D366';
        const secondary = colors.secondary || '#E0E3E6';
        document.documentElement.style.setProperty('--store-primary', primary);
        document.documentElement.style.setProperty('--store-secondary', secondary);
        setStore(result.data);
        // Don't render yet — wait for catalog so components don't crash
        // on missing products.banner etc. Catalog is fast (~same server).

        // ── Step 2: Catalog — products, categories, stockMap ──
        publicStoreAPI.getCatalog(lookup)
          .then(catalogResult => {
            if (catalogResult.success && catalogResult.data) {
              const { products, categories, stockMap: map } = catalogResult.data;
              setStore(prev => ({
                ...prev,
                config: {
                  ...prev.config,
                  // Merge catalog products (has items) over shell products (no items)
                  products: products
                    ? { ...prev.config?.products, ...products }
                    : prev.config?.products,
                  categories: categories || prev.config?.categories || [],
                },
              }));
              setStockMap(map || {});
            }
            setCatalogLoaded(true);
            setStatus('ready'); // ← render only after both responses
          })
          .catch(e => {
            console.warn('Catalog load failed:', e);
            setCatalogLoaded(true);
            setStatus('ready'); // still render shell if catalog fails
          });

      } catch (e) {
        console.error('Failed to load store:', e);
        setStatus('error');
      }
    })();
  }, []);

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f7f9fc]">
        <span className="material-symbols-outlined animate-spin text-4xl text-[#556067]">
          progress_activity
        </span>
      </div>
    );
  }

  if (status === 'not-found') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f7f9fc] text-center px-4">
        <span className="material-symbols-outlined text-6xl text-[#bbcbb9] mb-4">storefront</span>
        <h1 className="text-xl font-bold text-[#191c1e] mb-2">Store not found</h1>
        <p className="text-sm text-[#556067] max-w-sm">
          This store either doesn't exist or hasn't been published yet. Check the link and try again.
        </p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f7f9fc] text-center px-4">
        <span className="material-symbols-outlined text-6xl text-[#ba1a1a] mb-4">cloud_off</span>
        <h1 className="text-xl font-bold text-[#191c1e] mb-2">Can't reach the store right now</h1>
        <p className="text-sm text-[#556067] max-w-sm">Check your connection and refresh.</p>
      </div>
    );
  }

  if (window.location.pathname === '/staff') {
    return <StaffCounter storeId={store.id} subdomain={lookupKey} storeName={store.name || store.store_name} />;
  }

  const bookingConfig = store.config?.booking || {};
  // Infer service store if store_type is set, OR if booking config has staff/serviceType data
  const inferredStoreType = store.store_type ||
    (bookingConfig.staffMembers?.length > 0 || bookingConfig.serviceType ? 'service' : 'product');

  const builderData = {
    ...mapConfigToBuilderData(store.config),
    storeType: inferredStoreType,
    booking: bookingConfig,
  };

  return (
    <StorefrontApp
      builderData={builderData}
      storeId={store.id}
      device={device}
      className="min-h-screen"
      style={{ minHeight: '100vh', backgroundColor: builderData.brand.colors.background }}
      initialProductId={initialProductId}
      staffLogin={staffLogin}
      initialProfilePage={initialProfilePage}
      stockMap={stockMap}
    />
  );
}

export default App;
