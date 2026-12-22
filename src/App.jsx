import { getCapabilities } from './utils/storeTypes';
import React, { useState, useEffect } from 'react';
import StorefrontApp from './components/store-builder/Preview/StorefrontApp';
import { publicStoreAPI, API_BASE_URL } from './services/api';
import { parseProductIdFromPath } from './utils/productSlug';
import StaffCounter from './components/store-builder/Preview/StaffCounter';
import { parseProfileSlug } from './utils/profilePages';
import { setStockInfo } from './rental/stockInfo';
import { rentalApi } from './rental/rentalApi';
import { initClarity } from './utils/clarity';
import { setFavicon, storeFaviconFrom } from './utils/favicon';
import { initVisitorTracker } from './utils/visitorTracker';
import ConsentBanner from './components/ConsentBanner';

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
    showCategories: config?.products?.showCategories !== false,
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

  // Tab icon: the store's own favicon, else its logo, else the AapnaEstore icon.
  useEffect(() => { if (store) setFavicon(storeFaviconFrom(store)); }, [store]);
  // Visitor analytics: start Clarity once the store is known (its own project if the owner connected one).
  useEffect(() => {
    if (!store || !store.id) return;
    initClarity(store.clarity_project_id, store.subdomain);
  }, [store && store.id, store && store.clarity_project_id]);
  // The shop's own visitor numbers (anonymous count always; pages and time only if the visitor allowed it).
  useEffect(() => {
    if (!store || !store.id || !lookupKey) return;
    initVisitorTracker(lookupKey);
  }, [store && store.id, lookupKey]);
  // Rent availability (only options that are low or out are listed). Failure just means no notes are shown.
  useEffect(() => {
    if (!store || store.store_type !== 'rental' || !store.id) return;
    let off = false;
    rentalApi.availability(store.id).then((d) => { if (!off) setStockInfo({ rent: d || {} }); }).catch(() => {});
    return () => { off = true; };
  }, [store && store.id, store && store.store_type]);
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

    // Speed: shell + catalog are fetched IN PARALLEL (catalog only needs `lookup`),
    // and the last copy seen on this device is shown instantly while fresh data loads.
    // Set USE_LOCAL_CACHE=false to turn the instant-show part off.
    const USE_LOCAL_CACHE = true;
    const CACHE_MAX_AGE_MS = 6 * 60 * 60 * 1000;
    const cacheKey = 'sfcache_v1_' + lookup;
    const readCache = () => {
      if (!USE_LOCAL_CACHE) return null;
      try {
        const c = JSON.parse(localStorage.getItem(cacheKey) || 'null');
        if (c && c.shell && c.t && Date.now() - c.t < CACHE_MAX_AGE_MS) return c;
      } catch (e) { /* ignore */ }
      return null;
    };
    const writeCache = (shell, catalog) => {
      if (!USE_LOCAL_CACHE) return;
      try { localStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), shell, catalog })); } catch (e) { /* quota/private mode */ }
    };
    const merge = (shell, catalog) => {
      const colors = shell.config?.brand?.brandColors || {};
      document.documentElement.style.setProperty('--store-primary', colors.primary || '#25D366');
      document.documentElement.style.setProperty('--store-secondary', colors.secondary || '#E0E3E6');
      if (!catalog) return shell;
      const { products, categories } = catalog;
      return {
        ...shell,
        config: {
          ...shell.config,
          products: products ? { ...shell.config?.products, ...products } : shell.config?.products,
          categories: categories || shell.config?.categories || [],
        },
      };
    };

    let cancelled = false;
    const cached = readCache();
    let showedCache = false;
    if (cached && cached.catalog) {
      setStore(merge(cached.shell, cached.catalog));
      setStockMap(cached.catalog.stockMap || {});
      setStockInfo({ buyThresholds: cached.catalog.buyThresholds || {}, defaultBuy: cached.catalog.defaultBuyThreshold || 10 });
      setCatalogLoaded(true);
      setStatus('ready');
      showedCache = true;
    }

    const shellP = publicStoreAPI.getBySubdomain(lookup);
    const catalogP = publicStoreAPI.getCatalog(lookup).catch(e => { console.warn('Catalog load failed:', e); return null; });

    (async () => {
      try {
        const result = await shellP;
        if (cancelled) return;
        if (!result.success || !result.data) {
          if (showedCache) { try { localStorage.removeItem(cacheKey); } catch (e) { /* ignore */ } }
          setStatus('not-found');
          return;
        }
        const catalogResult = await catalogP;
        if (cancelled) return;
        const catalog = catalogResult && catalogResult.success && catalogResult.data ? catalogResult.data : null;
        setStore(merge(result.data, catalog));
        if (catalog) {
          setStockMap(catalog.stockMap || {});
          setStockInfo({ buyThresholds: catalog.buyThresholds || {}, defaultBuy: catalog.defaultBuyThreshold || 10 });
          writeCache(result.data, catalog);
        }
        setCatalogLoaded(true);
        setStatus('ready');
      } catch (e) {
        console.error('Failed to load store:', e);
        if (!cancelled && !showedCache) setStatus('error');
      }
    })();
    return () => { cancelled = true; };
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
    capabilities: store.capabilities || getCapabilities(inferredStoreType),
    rental: store.config?.rental || null,
    booking: bookingConfig,
  };

  return (
    <>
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
      <ConsentBanner buttonColor={builderData.brand.colors.button} buttonLabelColor={builderData.brand.colors.buttonLabel} />
    </>
  );
}

export default App;
