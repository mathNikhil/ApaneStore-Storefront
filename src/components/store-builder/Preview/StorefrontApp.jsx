import React, { useState, useRef, useEffect, useMemo } from 'react';
import PreviewHeader from './PreviewHeader';
import PreviewFooter from './PreviewFooter';
import { availablePages, parseProfileSlug, profilePagePath } from '../../../utils/profilePages';
import PreviewCustomerAuth from './PreviewCustomerAuth';
import PreviewHomeTab from './tabs/PreviewHomeTab';
import PreviewCartTab from './tabs/PreviewCartTab';
import RentalCartSection from '../../../rental/RentalCartSection';
import { rentalApi } from '../../../rental/rentalApi';
import { effectiveLine, sumLines } from '../../../rental/estimate';
import { RentalContext } from '../../../rental/RentalContext';
import MyRentals from '../../../rental/MyRentals';
import PreviewOrdersTab from './tabs/PreviewOrdersTab';
import RepeatLookup from './RepeatLookup';
import PreviewProfileTab from './tabs/PreviewProfileTab';
import { usePreviewData } from './hooks/usePreviewData';
import { customerCartAPI, API_BASE_URL } from '../../../services/api';
import { DeviceFrameContext } from './DeviceFrameContext';
import { ReviewsProvider } from './reviews/ReviewsContext';
import { readStaffMarker, endStaffCustomer } from './StaffCounter';
import QRScannerModal from './components/qr/QRScannerModal';
import ScannedProductModal from './components/qr/ScannedProductModal';
import { setTrackedPage, trackEvent } from '../../../utils/visitorTracker';
import { parseProductIdFromPath } from '../../../utils/productSlug';

const StorefrontApp = ({
  staffLogin = false,
  builderData,
  stockMap = {},
  storeId,
  device = 'desktop',
  className = '',
  style = {},
  initialProductId = null,
  initialProfilePage = null,
}) => {
  const [activeTab, setActiveTab] = useState(initialProfilePage ? 'profile' : 'home');
  const [profilePage, setProfilePage] = useState(initialProfilePage);
  const [isFirstTimeCustomer, setIsFirstTimeCustomer] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [customerToken, setCustomerToken] = useState(null);
  const [checkoutNeedsAuth, setCheckoutNeedsAuth] = useState(false);
  // Rental items waiting in the cart (kept in this browser only until the request is sent).
  const rentKey = `rental_cart_${storeId || 'x'}`;
  // Same item, same variant and size, overlapping or back-to-back dates: one booking covering the whole span.
  // A different variant or size stays its own line with its own deposit.
  const mergeRent = (list, line) => {
    const t = (x) => new Date(x).getTime();
    const same = (a, b) => a.productId === b.productId && (a.variantKey || a.variantLabel || '') === (b.variantKey || b.variantLabel || '') && t(a.start) <= t(b.end) && t(b.start) <= t(a.end);
    const out = [];
    let cur = line;
    for (const l of list) {
      if (same(l, cur)) cur = { ...l, start: t(l.start) <= t(cur.start) ? l.start : cur.start, end: t(l.end) >= t(cur.end) ? l.end : cur.end, quantity: Math.max(Number(l.quantity) || 1, Number(cur.quantity) || 1), merged: true };
      else out.push(l);
    }
    return { list: [...out, cur], merged: !!cur.merged };
  };
  const [rentLines, setRentLines] = useState(() => { try { const raw = JSON.parse(localStorage.getItem(rentKey) || '[]'); let acc = []; raw.forEach(l => { acc = mergeRent(acc, l).list; }); return acc; } catch (_) { return []; } });
  useEffect(() => { try { localStorage.setItem(rentKey, JSON.stringify(rentLines)); } catch (_) { /* private mode */ } }, [rentLines, rentKey]);
  const rentCart = { lines: rentLines, add: (l) => { try { trackEvent('rent_add', l && l.productId); } catch (e) { /* never block */ } const r = mergeRent(rentLines, l); setRentLines(r.list); return r.merged ? 'merged' : 'added'; }, remove: (id) => setRentLines(p => p.filter(x => x.id !== id)) };
  const [rentQuotes, setRentQuotes] = useState({});
  const [rentAgree, setRentAgree] = useState(false);
  const [ordersView, setOrdersView] = useState('buy');
  const [rentSent, setRentSent] = useState([]);
  const [rentMsg, setRentMsg] = useState('');
  const [rentBusy, setRentBusy] = useState(false);
  const [qrActive, setQrActive] = useState(false);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [scannedProduct, setScannedProduct] = useState(null);
  const API = 'https://api.aapnaestore.com';

  useEffect(() => {
    if (!storeId) return;
    try {
      const raw = localStorage.getItem(`customer_session_${storeId}`);
      if (raw) {
        const saved = JSON.parse(raw);
        const sevenDays = 7 * 24 * 60 * 60 * 1000;
        if (saved.loginTime && Date.now() - saved.loginTime > sevenDays) {
          localStorage.removeItem(`customer_session_${storeId}`);
        } else {
          setCustomer(saved.customer);
          setCustomerToken(saved.token);
        }
      }
    } catch (e) {
      console.error('Failed to load saved customer session:', e);
    }
  }, [storeId]);

  useEffect(() => {
    if (!storeId) return;
    fetch(`${API}/api/qr/status/${storeId}`)
      .then(r => r.json())
      .then(d => setQrActive(d.active || false))
      .catch(() => {});
  }, [storeId]);

  // Store pages live at /profile/<page>. Keep the address bar and the Back button in step.
  const openProfilePage = (slug) => { setActiveTab('profile'); setProfilePage(slug); };
  const closeProfilePage = () => setProfilePage(null);
  useEffect(() => {
    const onPop = () => {
      const slug = parseProfileSlug();
      if (slug) { setActiveTab('profile'); setProfilePage(slug); } else { setProfilePage(null); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    const onPage = window.location.pathname.startsWith('/profile/');
    if (activeTab === 'profile' && profilePage) {
      const target = profilePagePath(profilePage);
      if (window.location.pathname !== target) window.history.pushState(window.history.state, '', target + window.location.search);
    } else if (onPage) {
      window.history.replaceState(window.history.state, '', '/' + window.location.search);
    }
  }, [activeTab, profilePage]);
  const handleTabChange = (id) => { setProfilePage(null); setActiveTab(id); };

  const handleQRScanned = (product) => {
    setShowQRScanner(false);
    setScannedProduct(product);
  };

  const handleAuthenticated = async (customerData, token) => {
    setCustomer(customerData);
    setCustomerToken(token);
    setCheckoutNeedsAuth(false);
    // First time customer — no name yet → send to profile to fill details
    if (!customerData.name) {
      setIsFirstTimeCustomer(true);
      setTimeout(() => setActiveTab('profile'), 100);
    }
    try {
      localStorage.setItem(`customer_session_${storeId}`, JSON.stringify({ customer: customerData, token, loginTime: Date.now() }));
    } catch (e) {
      console.error('Failed to persist customer session:', e);
    }
    // Restore saved cart from backend
    try {
      const cartResult = await customerCartAPI.getCart(storeId, token);
      if (cartResult.success && cartResult.data?.items?.length > 0) {
        cartResult.data.items.forEach(item => {
          addToCart({ 
            id: item.productId, 
            name: item.productName,
            images: item.image ? [{ url: item.image }] : [],
            discount: item.discount || 0,
            variations: [{
              id: item.variationId,
              name: item.variationName,
              sizes: [{ id: item.sizeId, size: item.size, unit: item.unit, price: String(item.price), label: item.sizeLabel }]
            }]
          }, item.variationId, item.sizeId);
        });
      }
    } catch (e) {
      console.error('Failed to restore cart:', e);
    }
  };

  useEffect(() => {
    if (activeTab !== 'orders' || !customer) return;
    refreshOrders();
    const interval = setInterval(refreshOrders, 30000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, customer]);

  useEffect(() => {
    if (!customer) return;
    refreshProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer]);

  const rootRef = useRef(null);
  const [rootNode, setRootNode] = useState(null);
  useEffect(() => { setRootNode(rootRef.current); }, []);

  useEffect(() => {
    const heading = builderData?.brand?.fonts?.heading || 'Inter';
    const body = builderData?.brand?.fonts?.body || 'Inter';
    const fonts = [...new Set([heading, body])].map(f => f.replace(/ /g, '+') + ':wght@400;500;600;700').join('&family=');
    const linkId = 'store-google-fonts';
    let link = document.getElementById(linkId);
    if (!link) {
      link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = `https://fonts.googleapis.com/css2?family=${fonts}&display=swap`;
  }, [builderData?.brand?.fonts?.heading, builderData?.brand?.fonts?.body]);

  const flattenedData = useMemo(() => ({
    brandName: builderData.brand.brandName,
    tagline: builderData.brand.tagline,
    logo: builderData.brand.logo,
    brandColors: builderData.brand.colors,
    headingFont: builderData.brand.fonts.heading,
    bodyFont: builderData.brand.fonts.body,
    baseFontSize: builderData.brand.baseFontSize,
    navTabs: builderData.brand.navTabs || null,
    categories: builderData.products.categories,
    enableImageZoom: builderData.products.enableImageZoom,
    enableProductSearch: builderData.products.enableProductSearch,
    settings: {
      categoryImageSize: builderData.products.categoryImageSize || 'S',
      showCategories: builderData.products.showCategories !== false,
      categoryImageShape: builderData.products.categoryImageShape || 'circle',
      listingLayout: builderData.products.listingLayout || 'classic',
      autoSlideProductImages: builderData.products.autoSlideProductImages || false,
    },
    bannerImage: builderData.products.banner.image,
    bannerImages: builderData.products.banner.images || [],
    bannerTagline: builderData.products.banner.tagline,
    bannerSubtitle: builderData.products.banner.subtitle,
    bannerCta: builderData.products.banner.cta,
    bannerHeight: builderData.products.banner.height,
    bannerBgColor: builderData.products.banner.bgColor,
    textShadow: builderData.products.banner.textShadow !== undefined ? builderData.products.banner.textShadow : true,
    showCta: builderData.products.banner.showCta,
    showText: builderData.products.banner.showText,
    textAlignment: builderData.products.banner.textAlignment,
    textColor: builderData.products.banner.textColor,
    freeDelivery: builderData.cart.freeDelivery,
    freeDeliveryThreshold: builderData.cart.freeDeliveryThreshold,
    deliveryCharge: builderData.cart.deliveryCharge,
    showProgressBar: builderData.cart.showProgressBar,
    showDeliveryMessage: builderData.cart.showDeliveryMessage,
    enableGST: builderData.cart.enableGST,
    gstRate: builderData.cart.gstRate,
    taxLabel: builderData.cart.taxLabel,
    showGSTBreakdownCart: builderData.cart.showGSTBreakdownCart,
    tabName: builderData.cart.tabName || 'Cart',
    enableDineIn: builderData.cart.enableDineIn || false,
    dineInLabel: builderData.cart.dineInLabel || 'Dine In',
    showGSTBreakdownCheckout: builderData.cart.showGSTBreakdownCheckout,
    gstNumber: builderData.cart.gstNumber || '',
    codEnabled: builderData.payment.codEnabled,
    upiEnabled: builderData.payment.upiEnabled,
    cardEnabled: builderData.payment.cardEnabled,
    netBankingEnabled: builderData.payment.netBankingEnabled,
    upiId: builderData.payment.upiId,
    upiAppName: builderData.payment.upiAppName,
    showQRCode: builderData.payment.showQRCode,
    showUPIId: builderData.payment.showUPIId,
    defaultPayment: builderData.payment.defaultPayment,
    cashfreeEnabled: builderData.payment.cashfreeEnabled,
    addToCartLabel: builderData.products?.addToCartLabel || builderData.addToCartLabel || 'Add to Cart',
    stripeEnabled: builderData.payment.stripeEnabled,
    payment: {
      codEnabled: builderData.payment.codEnabled,
      upiEnabled: builderData.payment.upiEnabled,
      cardEnabled: builderData.payment.cardEnabled,
      netBankingEnabled: builderData.payment.netBankingEnabled,
      cashfreeEnabled: builderData.payment.cashfreeEnabled,
      addToCartLabel: builderData.products?.addToCartLabel || builderData.addToCartLabel || 'Add to Cart',
      stripeEnabled: builderData.payment.stripeEnabled,
      upiId: builderData.payment.upiId,
      upiAppName: builderData.payment.upiAppName,
      showQRCode: builderData.payment.showQRCode,
      showUPIId: builderData.payment.showUPIId,
      defaultPayment: builderData.payment.defaultPayment,
    },
    maxAddresses: builderData.address.maxAddresses,
    allowDefaultAddress: builderData.address.allowDefaultAddress,
    showAddressLabels: builderData.address.showAddressLabels,
    allowAddressEditing: builderData.address.allowAddressEditing,
    allowAddressDeletion: builderData.address.allowAddressDeletion,
    addressFields: builderData.address.fields,
    personalDetails: builderData.address.personalDetails,
    enableCancellation: builderData.order.enableCancellation,
    cancellationWindow: builderData.order.cancellationWindow,
    cancelOnlyConfirmed: builderData.order.cancelOnlyConfirmed,
    showCancelReason: builderData.order.showCancelReason,
    sendCancelEmail: builderData.order.sendCancelEmail,
    showStatusTimeline: builderData.order.showStatusTimeline,
    showEstimatedDelivery: builderData.order.showEstimatedDelivery,
    ordersTabName: builderData.order?.ordersTabName || 'Orders',
    officeNumber: builderData.profile.officeNumber,
    supportTime: builderData.profile.supportTime,
    supportEmail: builderData.profile.supportEmail,
    aboutUs: builderData.profile.aboutUs,
    storeAddress: builderData.profile.storeAddress || '',
    storeState: builderData.profile.storeState || '',
    storeCity: builderData.profile.storeCity || '',
    storePincode: builderData.profile.storePincode || '',
    returnPolicy: builderData.profile.returnPolicy || '',
    shippingInfo: builderData.profile.shippingInfo || '',
    storeLocations: builderData.profile.storeLocations || [],
    socialLinks: builderData.profile.socialLinks,
    feedbackLinks: builderData.profile.feedbackLinks,
    profile: { ...builderData.profile, shippingInfo: builderData.profile?.shippingInfo || '' },
    deliveryZones: builderData.cart?.deliveryZones || builderData.deliveryZones || [],
    dineInLocations: builderData.cart?.dineInLocations || builderData.dineInLocations || [],
    return: builderData.return,
    storeType: builderData.storeType || 'product',
    booking: builderData.booking || {},
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [builderData]);

  const {
    storeData,
    addToCart: addToCartBase,
    removeFromCart,
    updateQuantity,
    updateSlots,
    updateItemPrice,
    updateItemStaff,
    getCartItemCount,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    placeOrder,
    cancelOrder,
    refreshOrders,
    refreshProfile,
    updateProfileInfo,
  } = usePreviewData(flattenedData, storeId, customerToken);

  // Same as before, plus one anonymous "added to cart" count (only sent if the visitor allowed tracking).
  const addToCart = (product, ...rest) => {
    try { trackEvent('add_to_cart', product && product.id); } catch (e) { /* never block adding to cart */ }
    return addToCartBase(product, ...rest);
  };

  // Tell the visitor analytics which page the visitor is on (the product page is a pop-up that only changes the address).
  const trackRef = useRef({});
  trackRef.current = { activeTab, profilePage, products: storeData.products };
  useEffect(() => {
    const tick = () => {
      try {
        const { activeTab: tab, profilePage: pp, products } = trackRef.current;
        if (tab === 'home') {
          const pid = parseProductIdFromPath();
          if (pid) {
            const prod = (products || []).find((x) => String(x.id) === String(pid));
            setTrackedPage('product', pid, prod && prod.name);
          } else setTrackedPage('home');
        } else if (tab === 'cart') setTrackedPage('cart');
        else if (tab === 'orders') setTrackedPage('orders');
        else if (tab === 'profile') setTrackedPage(pp ? 'info' : 'profile');
        else setTrackedPage('other');
      } catch (e) { /* never break the shop */ }
    };
    tick();
    const t = setInterval(tick, 700);
    return () => clearInterval(t);
  }, []);

  const handleAddToCart = (productId, variationId, sizeId) => {
    const allProducts = storeData.products || [];
    const product = allProducts.find(p => p.id === productId);
    if (product) addToCart(product, variationId, sizeId);
  };

  const handleAddScannedToCart = (product, quantity) => {
    const variationId = product.variant_id || 'qr_v';
    const sizeId = product.size_id || 'qr_s';
    const cartProduct = {
      id: product.id,
      name: product.name,
      images: product.image_url ? [{ url: product.image_url }] : (Array.isArray(product.images) ? product.images.map(u => ({ url: u })) : []),
      discount: 0,
      variations: [{
        id: variationId,
        name: product.variation_name || '',
        sizes: [{
          id: sizeId,
          size: product.size || '',
          unit: product.unit || '',
          price: String(product.scanned_price || product.price || 0),
          label: product.size_label || ''
        }]
      }]
    };
    for (let i = 0; i < (quantity || 1); i++) {
      addToCart(cartProduct, variationId, sizeId);
    }
    setActiveTab('cart');
  };

  const handleDeleteAccount = async () => {
    try {
      const token = customerToken;
      if (token) {
        await fetch(`https://api.aapnaestore.com/api/store/${storeId}/customers/me/delete-account`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const resp = await fetch(`https://api.aapnaestore.com/api/store/${storeId}/customers/me/delete-account`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
      }
    } catch(e) { console.error('Delete account failed:', e); }
    handleLogout();
  };

  const handleLogout = () => {
    setCustomer(null);
    setCustomerToken(null);
    try {
      localStorage.removeItem(`customer_session_${storeId}`);
      localStorage.removeItem(`customer_12hr_${storeId}`);
    } catch (e) {
      console.error('Failed to clear customer session:', e);
    }
    setActiveTab('home');
  };

  // The header stays fixed at the top; the home page's search bar pins right under it
  const headerRef = useRef(null);
  const [headerH, setHeaderH] = useState(0);
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setHeaderH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Customer reviews: everything the review pieces need, shared through context so the
  // product pop-ups and listing layouts don't each have to pass it down.
  const reviewsValue = useMemo(() => ({
    enabled: !!storeId,                                   // existing reviews are always shown
    accepting: builderData?.reviews?.enabled !== false,   // false = store stopped collecting new reviews
    apiBase: API,
    storeId,
    colors: builderData?.brand?.colors || {},
    fonts: builderData?.brand?.fonts || {},
  }), [storeId, builderData?.reviews?.enabled, builderData?.brand?.colors, builderData?.brand?.fonts]);

  const AUTH_REQUIRED_TABS = ['orders']; // profile is now public

  const renderTab = () => {
    if (AUTH_REQUIRED_TABS.includes(activeTab) && !customer) {
      return (
        <PreviewCustomerAuth
          showStaffLink={staffLogin}
          brand={storeData.brand}
          storeId={storeId}
          onAuthenticated={handleAuthenticated}
          onCancel={() => setActiveTab('home')}
        />
      );
    }
    switch (activeTab) {
      case 'home':
        return (
          <PreviewHomeTab
            data={storeData}
            onAddToCart={handleAddToCart}
            device={device}
            stockMap={stockMap}
            initialProductId={initialProductId}
            storeId={storeId}
            customerToken={customerToken}
            isLoggedIn={!!customerToken}
            storeType={storeData.storeType || 'product'}
          />
        );
      case 'cart':
        return checkoutNeedsAuth ? (
          <PreviewCustomerAuth
          showStaffLink={staffLogin}
            brand={storeData.brand}
            storeId={storeId}
            onAuthenticated={handleAuthenticated}
            onCancel={() => setCheckoutNeedsAuth(false)}
          />
        ) : (
          <>
          <PreviewCartTab
            rental={rentalCtxValue && (rentLines.length || rentSent.length) ? {
              node: <RentalCartSection ctx={rentalCtxValue} brand={storeData.brand}
                quotes={rentQuotes} onQuote={onRentQuote} agree={rentAgree} onAgree={setRentAgree} totals={rentTotals}
                standalone={!buyCount} sent={rentSent} message={rentMsg} busy={rentBusy} onSend={sendRentals} />,
              count: rentLines.length, lines: rentLines, totals: rentTotals, settings: rentalCtxValue.settings,
              canProceed: rentCanProceed, precheck: precheckRentals, onPlaced: sendRentals } : null}
            data={{ ...storeData, storeId, apiBase: API }}
            updateQuantity={updateQuantity}
            updateSlots={updateSlots}
            updateItemPrice={updateItemPrice}
            updateItemStaff={updateItemStaff}
            removeFromCart={removeFromCart}
            onAddAddress={addAddress}
            counterMode={!!(customerToken && readStaffMarker(storeId) && readStaffMarker(storeId).staffToken)}
            onSwitchStaff={(item, sizeId) => {
              const prod = (storeData.products || []).find(pp => String(pp.id) === String(item.productId));
              if (!prod) return;
              removeFromCart(item.id);
              addToCart(prod, item.variationId, sizeId, { quantity: item.quantity || 1 });
            }}
            placeOrder={placeOrder}
            updateProfileInfo={updateProfileInfo}
            onGoToProfile={() => setActiveTab('profile')}
            isAuthenticated={!!customer}
            onRequireAuth={() => setCheckoutNeedsAuth(true)}
            storeType={storeData.storeType || 'product'}
            booking={storeData.booking || {}}
            tabName={storeData.cart?.tabName || ''}
          />
          </>
        );
      case 'orders':
        return (
          <>
          {rentalCtxValue && (
            <div className="px-4 pt-4 max-w-3xl mx-auto flex gap-2" data-testid="orders-switch">
              {[['buy', 'Buy'], ['rent', 'Rent']].map(([k, l]) => (
                <button key={k} onClick={() => setOrdersView(k)} className="px-4 py-1.5 rounded-full text-sm font-semibold border-2 bg-transparent" data-testid={`orders-${k}`}
                  style={ordersView === k ? { borderColor: builderData?.brand?.colors?.primary || '#006d2f', color: builderData?.brand?.colors?.primary || '#006d2f' } : { borderColor: builderData?.brand?.colors?.secondary || '#d1d5db', color: builderData?.brand?.colors?.fontBody || '#556067' }}>{l}</button>))}
            </div>)}
          {(() => {
            const sm = customerToken ? readStaffMarker(storeId) : null;
            if (!sm || !sm.staffToken || (rentalCtxValue && ordersView === 'rent')) return null;
            return <RepeatLookup storeId={storeId} staffToken={sm.staffToken} categories={storeData.categories || []} addToCart={addToCart}
              onGoToCart={() => setActiveTab('cart')} isService={(storeData.storeType || 'product') === 'service'} colors={storeData.brand?.colors || {}} />;
          })()}
          {rentalCtxValue && ordersView === 'rent' ? <MyRentals ctx={rentalCtxValue} colors={builderData?.brand?.colors || {}} products={storeData?.products} store={storeData} /> : (
          <PreviewOrdersTab
            data={storeData}
            cancelOrder={cancelOrder}
            addToCart={addToCart}
            onGoToCart={() => setActiveTab('cart')}
            storeId={storeId}
            customerToken={customerToken}
            storeType={storeData.storeType || 'product'}
            ordersTabName={storeData.cart?.ordersTabName || ''}
            staffMode={(() => { const sm = customerToken ? readStaffMarker(storeId) : null; return sm && sm.staffToken ? { staffName: sm.staffName } : null; })()}
          />)}
          </>
        );
      case 'profile':
        if (checkoutNeedsAuth && !customer) {
          return (
            <PreviewCustomerAuth
          showStaffLink={staffLogin}
              brand={storeData.brand}
              storeId={storeId}
              onAuthenticated={(data, token) => { 
                handleAuthenticated(data, token); 
                setCheckoutNeedsAuth(false);
                // Small delay to let token propagate before showing profile
                setTimeout(() => setActiveTab('profile'), 100);
              }}
              onCancel={() => setCheckoutNeedsAuth(false)}
            />
          );
        }
        return (
          <PreviewProfileTab
            data={storeData}
            isAuthenticated={!!customer}
            onRequireAuth={() => setCheckoutNeedsAuth(true)}
            customerMobile={customer?.phone}
            addAddress={addAddress}
            updateAddress={updateAddress}
            deleteAddress={deleteAddress}
            setDefaultAddress={setDefaultAddress}
            updateProfileInfo={updateProfileInfo}
            onLogout={handleLogout}
            onDeleteAccount={handleDeleteAccount}
            isFirstTime={isFirstTimeCustomer}
            onProfileSaved={() => { setIsFirstTimeCustomer(false); }}
            profilePage={profilePage}
            onOpenProfilePage={openProfilePage}
            onCloseProfilePage={closeProfilePage}
          />
        );
      default:
        return (
          <PreviewHomeTab
            data={storeData}
            onAddToCart={handleAddToCart}
            device={device}
            stockMap={stockMap}
            initialProductId={initialProductId}
            storeType={storeData.storeType || 'product'}
          />
        );
    }
  };

  // Rental: only in the live storefront of a rental store whose tenant switched rentals on.
  const buyCount = (storeData?.cart?.items || []).length;
  const onRentQuote = (id, q) => setRentQuotes(p => (p[id] === q || (!p[id] && !q)) ? p : { ...p, [id]: q });
  const rentSettings = { ...(builderData?.rental || {}), gstPercent: storeData?.cart?.enableGST ? (Number(storeData.cart.gstRate) || 0) : 0 };
  const rentTotals = (sumLines(rentLines.map(l => effectiveLine(l, rentQuotes[l.id], rentSettings))));
  const rentNeedsTerms = !!(builderData?.rental?.terms);
  const rentProblem = () => {
    if (rentNeedsTerms && !rentAgree) return 'Please accept the rental terms to continue.';
    const past = rentLines.find(l => new Date(l.start).getTime() < Date.now());
    if (past) return `${past.name}: the start time has already passed. Remove it and pick new dates.`;
    const bad = rentLines.find(l => rentQuotes[l.id] && rentQuotes[l.id].available === false);
    if (bad) return `${bad.name} is not available for these dates. Remove it or change the dates.`;
    return '';
  };
  const rentCanProceed = () => { const m = rentProblem(); setRentMsg(m); return !m; };
  // Runs before the buy order is placed, so a rental problem never leaves the customer with half an order.
  const precheckRentals = async () => {
    const first = rentProblem(); if (first) { setRentMsg(first); return first; }
    for (const l of rentLines) {
      try {
        const q = await rentalApi.quote(storeId, customerToken, { productId: l.productId, start: l.start, end: l.end, quantity: l.quantity, variantKey: l.variantKey || '' });
        if (q.available === false) { const m = `${l.name} is not available for these dates. Remove it or change the dates.`; setRentMsg(m); return m; }
      } catch (e) { const m = `${l.name}: ${e.message}`; setRentMsg(m); return m; }
    }
    return '';
  };
  const sendRentals = async (orderUuid) => {
    const linkTo = typeof orderUuid === 'string' ? orderUuid : null;
    if (!customerToken) { setCheckoutNeedsAuth(true); return; }
    if (!rentCanProceed()) return;
    try { trackEvent('rent_send'); } catch (e) { /* never block */ }
    setRentBusy(true); setRentMsg('');
    const done = [];
    for (const l of [...rentLines]) {
      try {
        const r = await rentalApi.create(storeId, customerToken, { productId: l.productId, start: l.start, end: l.end, quantity: l.quantity, note: l.note, variantLabel: l.variantLabel, variantKey: l.variantKey || '' });
        done.push(r); rentCart.remove(l.id);
        if (linkTo && r && r.id) { try { await rentalApi.linkOrder(storeId, customerToken, r.id, linkTo); } catch (_) { /* bill just shows no rental section */ } }
      } catch (e) { setRentMsg(`${l.name}: ${e.message}`); }
    }
    if (done.length) setRentSent(prev => [...prev, ...done]);
    setRentBusy(false);
  };
  const rentalCtxValue = (builderData?.capabilities?.rent && builderData?.rental?.enabled === true && storeId)
    ? { enabled: true, storeId, customerToken, settings: builderData.rental, cart: rentCart, goToCart: () => setActiveTab('cart'), gstEnabled: !!storeData?.cart?.enableGST, requireLogin: () => { setCheckoutNeedsAuth(true); setActiveTab('cart'); } }
    : null;

  return (
    <RentalContext.Provider value={rentalCtxValue}>
    <div
      ref={rootRef}
      className={`store-root flex flex-col relative ${className}`}
      style={{
        ...style,
        '--font-heading': builderData?.brand?.fonts?.heading || 'Inter',
        '--font-body': builderData?.brand?.fonts?.body || 'Inter',
        '--color-font-header': builderData?.brand?.colors?.fontHeader || '#191C1E',
        '--color-font-body': builderData?.brand?.colors?.fontBody || '#556067',
        '--store-sticky-top': `${headerH}px`,
        fontFamily: `'${builderData?.brand?.fonts?.body || 'Inter'}', sans-serif`,
      }}
    >
      <ReviewsProvider value={reviewsValue}>
      <DeviceFrameContext.Provider value={rootNode}>
        {(() => {
          const sm = customerToken ? readStaffMarker(storeId) : null;
          if (!sm || !sm.customerName) return null;
          return (
            <div style={{ background: '#1a1a2e', color: '#fff', padding: '8px 12px', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span>Counter order{sm.outletName ? ` · ${sm.outletName}` : ''} · taken by <b>{sm.staffName}</b></span>
              <button onClick={async () => { try { sessionStorage.removeItem('ae_counter_prefill'); } catch (e) { /* ignore */ } try { await fetch(`${API_BASE_URL}/api/store/${storeId}/staff-orders/next-customer`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sm.staffToken}` }, body: '{}' }); } catch (e) { /* reload anyway */ } window.location.href = '/' + window.location.search; }}
                style={{ background: '#fff', color: '#1a1a2e', border: 'none', borderRadius: 6, padding: '4px 10px', fontWeight: 700, cursor: 'pointer' }}>Next customer</button>
              <button onClick={() => { try { localStorage.removeItem(`staff_counter_${storeId}`); } catch (e) { /* ignore */ } endStaffCustomer(storeId); window.location.href = '/staff' + window.location.search; }}
                style={{ background: 'transparent', color: '#fff', border: '1px solid #fff', borderRadius: 6, padding: '4px 10px', fontWeight: 600, cursor: 'pointer' }}>Staff sign out</button>
            </div>
          );
        })()}
        <div ref={headerRef} className="sticky top-0 z-40">
          <PreviewHeader
            brand={storeData.brand || {}}
            cartCount={getCartItemCount()}
            qrActive={qrActive}
            onScanClick={() => setShowQRScanner(true)}
          />
        </div>
        <div className="flex-1 pb-20">
          {renderTab()}
          {/* Brand line on browsing pages only; no exit links on cart / orders. */}
          {(activeTab === 'home' || activeTab === 'profile') && (() => {
            const pgs = availablePages(storeData.profile);
            if (!pgs.length) return null;
            return (
              <nav aria-label="Store pages" className="px-4 pt-8 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px]" style={{ color: 'var(--color-font-body)' }}>
                {pgs.map((pg) => (
                  <a key={pg.id} href={profilePagePath(pg.slug)} style={{ textDecoration: 'underline', opacity: 0.85 }}
                    onClick={(e) => { e.preventDefault(); openProfilePage(pg.slug); }}>{pg.title}</a>
                ))}
              </nav>
            );
          })()}
          {(activeTab === 'home' || activeTab === 'profile') && (
            <p className="px-4 pt-3 pb-2 text-center text-[11px]" style={{ color: 'var(--color-font-body)', opacity: 0.75 }}>
              Built with{' '}
              <a href="https://aapnaestore.com/profile/aboutus?utm_source=storefront&utm_medium=footer&utm_campaign=built-with" target="_blank" rel="noopener" style={{ textDecoration: 'underline' }}>AapnaEstore</a>
              {' · '}
              <button type="button" onClick={() => window.dispatchEvent(new Event('ae-open-consent'))} style={{ textDecoration: 'underline' }}>Privacy choices</button>
            </p>
          )}
        </div>
        <div className="flex-shrink-0">
          <PreviewFooter
            activeTab={activeTab}
            onChange={handleTabChange}
            brandColors={storeData.brand?.colors || {}}
            brandFonts={storeData.brand?.fonts || { heading: 'Inter', body: 'Inter' }}
            cartTabName={storeData.cart?.tabName || 'Cart'}
            ordersTabName={storeData.cart?.ordersTabName || 'Orders'}
            storeType={storeData.storeType || 'product'}
            navTabs={storeData.brand?.navTabs || null}
          />
        </div>
      </DeviceFrameContext.Provider>
      </ReviewsProvider>

      {showQRScanner && (
        <QRScannerModal
          storeId={storeId}
          primaryColor={storeData.brand?.colors?.primary}
          onAddToCart={handleAddScannedToCart}
          onClose={() => setShowQRScanner(false)}
          customerToken={customerToken}
          addToCartLabel={storeData.products?.addToCartLabel || storeData.addToCartLabel || 'Add to Cart'}
        />
      )}
      {scannedProduct && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
          zIndex: 1000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center'
        }} onClick={() => setScannedProduct(null)}>
          <div style={{
            background: '#fff', borderRadius: '20px 20px 0 0',
            padding: 24, width: '100%', maxWidth: 480, maxHeight: '80vh', overflowY: 'auto'
          }} onClick={e => e.stopPropagation()}>
            <ScannedProductModal
              product={scannedProduct}
              primaryColor={storeData.brand?.colors?.primary}
              onAddToCart={handleAddScannedToCart}
              onScanAgain={() => { setScannedProduct(null); setShowQRScanner(true); }}
              addToCartLabel={storeData.products?.addToCartLabel || storeData.addToCartLabel || 'Add to Cart'}
            />
          </div>
        </div>
      )}
    </div>
    </RentalContext.Provider>
  );
};

export default StorefrontApp;
