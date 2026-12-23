import { useState, useEffect } from 'react';
import { customerOrderAPI, customerProfileAPI, customerCartAPI } from '../../../../services/api';

// Helper function to adapt product for preview
const adaptProductForPreview = (builderProduct) => {
  const getPriceDisplay = (product) => {
    if (!product.variations || product.variations.length === 0) {
      return { price: '0', originalPrice: '0', discount: 0 };
    }

    const firstVariation = product.variations[0];
    if (!firstVariation.sizes || firstVariation.sizes.length === 0) {
      return { price: '0', originalPrice: '0', discount: 0 };
    }

    const firstSize = firstVariation.sizes[0];
    const price = parseFloat(firstSize.price) || 0;
    const discount = product.discount || 0;
    const originalPrice = discount > 0 ? price / (1 - discount / 100) : price;

    return {
      price: price.toFixed(2),
      originalPrice: originalPrice.toFixed(2),
      discount: discount,
    };
  };

  return {
    id: builderProduct.id,
    name: builderProduct.name,
    description: builderProduct.description || 'No description available',
    images: builderProduct.images || [],
    price: getPriceDisplay(builderProduct),
    variations: (builderProduct.variations || []).map(v => ({
      id: v.id,
      name: v.name,
      image: v.image || null,
      imageIndex: v.imageIndex !== undefined ? v.imageIndex : null,
      sizes: (v.sizes || []).map(s => {
        // For service stores: s.size = staff name (or "All Staff"), s.unit = duration in mins
        // For product stores: s.size = size value (e.g. "M"), s.unit = unit (e.g. "kg")
        const isServiceSize = s.unit && isNaN(Number(s.unit)) === false && Number(s.unit) > 0 && isNaN(parseInt(s.size)) === false
          ? false  // legacy: size is numeric duration
          : s.unit && !isNaN(Number(s.unit)) && Number(s.unit) > 0 && isNaN(parseInt(s.size));
        // Detect service row: unit is a positive number (duration mins) and size is text (staff name or "All Staff")
        const durationMins = parseInt(s.unit);
        const isServiceRow = !isNaN(durationMins) && durationMins > 0 && isNaN(parseInt(s.size));
        let label;
        if (isServiceRow) {
          const staffPart = (!s.size || s.size === 'All Staff') ? 'All Staff' : s.size;
          label = `${staffPart} • ${durationMins} mins`;
        } else {
          label = `${s.size}${s.unit ? ' ' + s.unit : ''}`;
        }
        return {
          id: s.id,
          label,
          size: s.size,
          unit: s.unit,
          price: s.price
        };
      })
    })),
    discount: builderProduct.discount || 0,
    gstRate: builderProduct.gstRate ?? null,
    bulkPricing: builderProduct.bulkPricing || false,
    rental: builderProduct.rental || undefined,
    isPreview: true
  };
};

const adaptCategoryForPreview = (builderCategory) => {
  return {
    id: builderCategory.id,
    name: builderCategory.name,
    image: builderCategory.image || null,
    products: (builderCategory.products || []).map(adaptProductForPreview)
  };
};

const generateOrderId = () => `ORD-${Date.now()}`;

const ORDER_STATUS_TEXT = {
  pending: 'Order Placed',
  confirmed: 'Confirmed',
  processing: 'Processing',
  accepted: 'Accepted',
  ready_to_deliver: 'Ready to Deliver',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  // Service / appointment statuses
  in_progress: 'In Progress',
  completed: 'Completed',
  no_show: 'Missed Appointment',
};

// Service stores use appointment-appropriate labels for all statuses
const SERVICE_STATUS_TEXT = {
  pending: 'Booking Placed',
  confirmed: 'Appointment Confirmed',
  processing: 'In Progress',
  in_progress: 'In Progress',
  delivered: 'Session Complete',
  completed: 'Session Complete',
  cancelled: 'Booking Cancelled',
  no_show: 'Missed Appointment',
};

const formatAddressLine = (addr) => {
  if (!addr) return '';
  return [addr.addressLine1, addr.addressLine2, addr.city, addr.state, addr.pincode]
    .filter(Boolean)
    .join(', ');
};

export const usePreviewData = (builderData, storeId, customerToken) => {
  const [storeData, setStoreData] = useState({
    brand: {
      name: 'Organic Flour Co.',
      tagline: '',
      logo: null,
      colors: {
        primary: '#25D366',
        secondary: '#E0E3E6',
        background: '#FFFFFF',
        button: '#25D366',
        buttonLabel: '#005523',
        fontHeader: '#191C1E',
        fontBody: '#556067',
      },
      fonts: {
        heading: 'Inter',
        body: 'Inter',
      },
      navTabs: null,
    },
    products: [],
    categories: [],
    // Store-wide display settings (Step 2, applies to every product)
    settings: {
      enableImageZoom: builderData.enableImageZoom !== false,
      categoryImageSize: builderData.settings?.categoryImageSize || builderData.categoryImageSize || 'S',
      showCategories: (builderData.settings?.showCategories ?? builderData.showCategories) !== false,
      categoryImageShape: builderData.settings?.categoryImageShape || builderData.categoryImageShape || 'circle',
      autoSlideProductImages: builderData.settings?.autoSlideProductImages || builderData.autoSlideProductImages || false,
      listingLayout: builderData.settings?.listingLayout || builderData.listingLayout || 'classic',
    },
    banner: {
      image: null,
      tagline: '',
      subtitle: '',
      cta: 'Shop Now',
      height: 400,
      bgColor: '#25D366',
      showText: true,
      showCta: true,
      textAlignment: 'center',
      textColor: '#FFFFFF',
      textShadow: true,
    },
    cart: {
      items: [],
      enableDineIn: false,
      dineInLabel: 'Dine In',
      freeDelivery: true,
      freeDeliveryThreshold: 500,
      deliveryCharge: 40,
      showProgressBar: true,
      showDeliveryMessage: true,
      enableGST: true,
      gstRate: 5,
      gstNumber: '',
      tabName: 'Cart',
      ordersTabName: 'Orders',
      taxLabel: 'GST',
      showGSTBreakdownCart: true,
      showGSTBreakdownCheckout: true,
      deliveryZones: [],
      dineInLocations: [],
    },
    // Real orders placed during this preview session (starts empty on purpose —
    // no mock/random orders, so the tenant sees exactly what a customer would).
    orders: [],
    profile: {
      name: '',
      email: '',
      // Collected only if the tenant turned on "Personal Details" in Step 5 — set from refreshProfile()
      // once the customer logs in, and written back whenever they fill one in at checkout.
      dateOfBirth: '',
      dateOfAnniversary: '',
      // Shared address book — used by BOTH the Profile tab and the Cart/checkout tab.
      // ✅ Starts empty — real addresses are loaded via refreshProfile()
      // once the customer logs in, and saved to the backend from here on.
      addresses: [],
      // Step 7 fields
      officeNumber: '',
      supportTime: '',
      supportEmail: '',
      aboutUs: 'We help small businesses create their own e-commerce stores easily.',
      socialLinks: {
        facebook: '',
        instagram: '',
        twitter: '',
        youtube: '',
      },
      feedbackLinks: {
        facebookReviews: '',
        instagramFeedback: '',
      },
    },
    // Step 5: which address fields to show/require, and address-book rules
    address: {
      maxAddresses: 3,
      allowDefaultAddress: true,
      showAddressLabels: true,
      allowAddressEditing: true,
      allowAddressDeletion: true,
      fields: {
        recipientName: true,
        recipientMobile: true,
        addressLine1: true,
        addressLine2: false,
        city: true,
        state: true,
        pincode: true,
        landmark: false,
      },
      personalDetails: {
        enabled: false,
        fields: { dateOfBirth: true, dateOfAnniversary: true },
      },
    },
    // Step 4: payment methods available at checkout
    payment: {
      cashfreeEnabled: builderData.cashfreeEnabled ?? builderData.payment?.cashfreeEnabled ?? false,
      stripeEnabled: builderData.stripeEnabled ?? builderData.payment?.stripeEnabled ?? false,
      codEnabled: true,
      upiEnabled: true,
      cardEnabled: false,
      netBankingEnabled: false,
      upiId: '',
      upiAppName: '',
      showQRCode: true,
      showUPIId: true,
      partialPaymentEnabled: builderData.partialPaymentEnabled ?? false,
      partialPaymentPercent: builderData.partialPaymentPercent ?? 10,
      defaultPayment: 'cod',
    },
    // Step 6: order cancellation + status-tracker display rules
    orderConfig: {
      enableCancellation: true,
      cancellationWindow: 2,
      cancelOnlyConfirmed: true,
      showCancelReason: true,
      sendCancelEmail: true,
      showStatusTimeline: true,
      showEstimatedDelivery: true,
    },
    // ✅ Step 8: return policy — was missing entirely before, so
    // data.return was always undefined and every check silently fell back
    // to a hardcoded default regardless of what a tenant actually set.
    return: {
      isEnabled: true,
      returnWindowDays: 7,
      restockingFeePercent: 0,
      returnShippingMethod: 'customer-pays',
      requirePhotos: false,
      requireReason: true,
      allowedReasons: [],
    },
    storeType: 'product',
    booking: {},
  });

  useEffect(() => {
    if (builderData) {
      setStoreData(prev => ({
        ...prev,
        brand: {
          ...prev.brand,
          name: builderData.brandName || prev.brand.name,
          tagline: builderData.tagline || prev.brand.tagline,
          logo: builderData.logo || prev.brand.logo,
          colors: {
            ...prev.brand.colors,
            primary: builderData.brandColors?.primary || prev.brand.colors.primary,
            secondary: builderData.brandColors?.secondary || prev.brand.colors.secondary,
            background: builderData.brandColors?.background || prev.brand.colors.background,
            button: builderData.brandColors?.button || prev.brand.colors.button,
            buttonLabel: builderData.brandColors?.buttonLabel || prev.brand.colors.buttonLabel,
            fontHeader: builderData.brandColors?.fontHeader || builderData.brandColors?.font || prev.brand.colors.fontHeader,
            fontBody: builderData.brandColors?.fontBody || prev.brand.colors.fontBody,
          },
          fonts: {
            heading: builderData.headingFont || prev.brand.fonts.heading,
            body: builderData.bodyFont || prev.brand.fonts.body,
          },
          navTabs: builderData.navTabs !== undefined ? builderData.navTabs : prev.brand.navTabs,
        },
        banner: {
          ...prev.banner,
          image: builderData.bannerImage || prev.banner.image,
          images: builderData.bannerImages || prev.banner.images || [],
          tagline: builderData.bannerTagline || prev.banner.tagline,
          subtitle: builderData.bannerSubtitle || prev.banner.subtitle,
          cta: builderData.bannerCta || prev.banner.cta,
          height: builderData.bannerHeight || prev.banner.height,
          bgColor: builderData.bannerBgColor || prev.banner.bgColor,
          showText: builderData.showText !== undefined ? builderData.showText : prev.banner.showText,
          showCta: builderData.showCta !== undefined ? builderData.showCta : prev.banner.showCta,
          textAlignment: builderData.textAlignment || prev.banner.textAlignment,
          textColor: builderData.textColor || prev.banner.textColor,
          textShadow: builderData.textShadow !== undefined ? builderData.textShadow : prev.banner.textShadow,
        },
        categories: builderData.categories ? builderData.categories.map(cat => ({
            ...adaptCategoryForPreview(cat),
            products: (cat.products || []).filter(p => !p._archived).map(adaptProductForPreview)
          })).filter(cat => cat.products.length > 0) : prev.categories,
        products: builderData.categories ? builderData.categories.flatMap(cat => (cat.products || []).filter(p => !p._archived)).map(adaptProductForPreview) : prev.products,
        addToCartLabel: builderData.addToCartLabel || builderData.products?.addToCartLabel || prev.addToCartLabel || 'Add to Cart',
        settings: {
          ...prev.settings,
          enableImageZoom: builderData.enableImageZoom !== false,
          // Read the settings whether they arrive nested (settings.x) or flat (x), so the
          // live storefront and the builder preview can never drift apart again.
          categoryImageSize: builderData.settings?.categoryImageSize || builderData.categoryImageSize || prev.settings?.categoryImageSize || 'S',
          showCategories: (builderData.settings?.showCategories ?? builderData.showCategories ?? prev.settings?.showCategories) !== false,
          categoryImageShape: builderData.settings?.categoryImageShape || builderData.categoryImageShape || prev.settings?.categoryImageShape || 'circle',
          autoSlideProductImages: (builderData.settings?.autoSlideProductImages ?? builderData.autoSlideProductImages ?? prev.settings?.autoSlideProductImages) || false,
          listingLayout: builderData.settings?.listingLayout || builderData.listingLayout || prev.settings?.listingLayout || 'classic',
        },
        cart: {
          ...prev.cart,
          enableDineIn: builderData.enableDineIn ?? prev.cart.enableDineIn,
          dineInLabel: builderData.dineInLabel || prev.cart.dineInLabel,
          freeDelivery: builderData.freeDelivery ?? prev.cart.freeDelivery,
          freeDeliveryThreshold: Number(builderData.freeDeliveryThreshold) || prev.cart.freeDeliveryThreshold,
          deliveryCharge: Number(builderData.deliveryCharge) || prev.cart.deliveryCharge,
          showProgressBar: builderData.showProgressBar ?? prev.cart.showProgressBar,
          showDeliveryMessage: builderData.showDeliveryMessage ?? prev.cart.showDeliveryMessage,
          enableGST: builderData.enableGST ?? prev.cart.enableGST,
          gstRate: Number(builderData.gstRate) ?? prev.cart.gstRate,
          gstNumber: builderData.gstNumber ?? prev.cart.gstNumber,
          tabName: builderData.tabName || prev.cart.tabName,
          ordersTabName: builderData.ordersTabName || builderData.order?.ordersTabName || prev.cart.ordersTabName,
          taxLabel: builderData.taxLabel || prev.cart.taxLabel,
          showGSTBreakdownCart: builderData.showGSTBreakdownCart ?? prev.cart.showGSTBreakdownCart,
          showGSTBreakdownCheckout: builderData.showGSTBreakdownCheckout ?? prev.cart.showGSTBreakdownCheckout,
          deliveryZones: builderData.deliveryZones || builderData.cart?.deliveryZones || prev.cart.deliveryZones || [],
          dineInLocations: builderData.dineInLocations || builderData.cart?.dineInLocations || prev.cart.dineInLocations || [],
        },
        // ============================================
        // STEP 7: PROFILE DATA (About Us / Support Details)
        // ============================================
        profile: {
          ...prev.profile,
          officeNumber: builderData.profile?.officeNumber || builderData.profileSettings?.officeNumber || builderData.officeNumber || prev.profile.officeNumber,
          supportTime: builderData.profile?.supportTime || builderData.profileSettings?.supportTime || builderData.supportTime || prev.profile.supportTime,
          supportEmail: builderData.profile?.supportEmail || builderData.profileSettings?.supportEmail || builderData.supportEmail || prev.profile.supportEmail,
          aboutUs: builderData.profile?.aboutUs || builderData.profileSettings?.aboutUs || builderData.aboutUs || prev.profile.aboutUs,
          storeAddress: builderData.profile?.storeAddress || builderData.profileSettings?.storeAddress || builderData.storeAddress || prev.profile.storeAddress || '',
          storeState: builderData.profile?.storeState || builderData.profileSettings?.storeState || builderData.storeState || prev.profile.storeState || '',
          storeCity: builderData.profile?.storeCity || builderData.profileSettings?.storeCity || builderData.storeCity || prev.profile.storeCity || '',
          storePincode: builderData.profile?.storePincode || builderData.profileSettings?.storePincode || builderData.storePincode || prev.profile.storePincode || '',
          returnPolicy: builderData.profile?.returnPolicy || builderData.profileSettings?.returnPolicy || builderData.returnPolicy || prev.profile.returnPolicy || '',
          shippingInfo: builderData.profile?.shippingInfo || builderData.profileSettings?.shippingInfo || builderData.shippingInfo || prev.profile.shippingInfo || '',
          storeLocations: builderData.profile?.storeLocations || builderData.profileSettings?.storeLocations || builderData.storeLocations || prev.profile.storeLocations || [],
          pages: builderData.profile?.pages || builderData.profileSettings?.pages || prev.profile.pages || {},
          socialLinks: {
            ...prev.profile.socialLinks,
            ...(builderData.profile?.socialLinks || builderData.profileSettings?.socialLinks || builderData.socialLinks || {}),
          },
          feedbackLinks: {
            ...prev.profile.feedbackLinks,
            ...(builderData.profile?.feedbackLinks || builderData.profileSettings?.feedbackLinks || builderData.feedbackLinks || {}),
          },
        },
        // ============================================
        // STEP 5: ADDRESS CONFIG (which fields to show, limits)
        // ============================================
        address: {
          ...prev.address,
          maxAddresses: builderData.maxAddresses ?? prev.address.maxAddresses,
          allowDefaultAddress: builderData.allowDefaultAddress ?? prev.address.allowDefaultAddress,
          showAddressLabels: builderData.showAddressLabels ?? prev.address.showAddressLabels,
          allowAddressEditing: builderData.allowAddressEditing ?? prev.address.allowAddressEditing,
          allowAddressDeletion: builderData.allowAddressDeletion ?? prev.address.allowAddressDeletion,
          fields: {
            ...prev.address.fields,
            ...(builderData.addressFields || {}),
          },
          personalDetails: {
            ...prev.address.personalDetails,
            ...(builderData.personalDetails || {}),
            fields: {
              ...prev.address.personalDetails.fields,
              ...((builderData.personalDetails || {}).fields || {}),
            },
          },
        },
        // ============================================
        // STEP 4: PAYMENT METHODS
        // ============================================
        payment: {
          ...prev.payment,
          codEnabled: builderData.codEnabled ?? prev.payment.codEnabled,
          upiEnabled: builderData.upiEnabled ?? prev.payment.upiEnabled,
          cardEnabled: builderData.cardEnabled ?? prev.payment.cardEnabled,
          netBankingEnabled: builderData.netBankingEnabled ?? prev.payment.netBankingEnabled,
          upiId: builderData.upiId || prev.payment.upiId,
          upiAppName: builderData.upiAppName || prev.payment.upiAppName,
          showQRCode: builderData.showQRCode ?? prev.payment.showQRCode,
          showUPIId: builderData.showUPIId ?? prev.payment.showUPIId,
          defaultPayment: builderData.defaultPayment || prev.payment.defaultPayment,
          cashfreeEnabled: builderData.cashfreeEnabled ?? builderData.payment?.cashfreeEnabled ?? prev.payment.cashfreeEnabled,
          stripeEnabled: builderData.stripeEnabled ?? builderData.payment?.stripeEnabled ?? prev.payment.stripeEnabled,
          partialPaymentEnabled: builderData.partialPaymentEnabled ?? prev.payment.partialPaymentEnabled ?? false,
          partialPaymentPercent: builderData.partialPaymentPercent ?? prev.payment.partialPaymentPercent ?? 10,
        },
        // ============================================
        // STEP 6: ORDER TRACKER / CANCELLATION CONFIG
        // ============================================
        orderConfig: {
          ...prev.orderConfig,
          enableCancellation: builderData.enableCancellation ?? prev.orderConfig.enableCancellation,
          cancellationWindow: builderData.cancellationWindow ?? prev.orderConfig.cancellationWindow,
          cancelOnlyConfirmed: builderData.cancelOnlyConfirmed ?? prev.orderConfig.cancelOnlyConfirmed,
          showCancelReason: builderData.showCancelReason ?? prev.orderConfig.showCancelReason,
          sendCancelEmail: builderData.sendCancelEmail ?? prev.orderConfig.sendCancelEmail,
          showStatusTimeline: builderData.showStatusTimeline ?? prev.orderConfig.showStatusTimeline,
          showEstimatedDelivery: builderData.showEstimatedDelivery ?? prev.orderConfig.showEstimatedDelivery,
        },
        // ✅ Step 8: return policy — was never mapped here at all before,
        // so isReturnEnabled/returnWindowDays/etc always fell back to
        // hardcoded defaults regardless of what a tenant actually
        // configured (or disabled) in the builder.
        return: builderData.return ? { ...prev.return, ...builderData.return } : prev.return,
        storeType: builderData.storeType || prev.storeType || 'product',
        booking: builderData.booking || prev.booking || {},
      }));
    }
  }, [builderData]);

  // ============================================
  // LOAD CART FROM BACKEND on mount / login
  // ============================================
  useEffect(() => {
    if (!storeId || !customerToken) return;
    customerCartAPI.getCart(storeId, customerToken)
      .then(result => {
        const items = result?.data?.items;
        if (Array.isArray(items) && items.length > 0) {
          setStoreData(prev => ({
            ...prev,
            cart: { ...prev.cart, items },
          }));
        }
      })
      .catch(() => {}); // fail silently — customer just gets empty cart
  }, [storeId, customerToken]);

  // ============================================
  // AUTO-SAVE CART — persists cart to backend on every change
  // Only saves when customer is logged in (token exists)
  // ============================================
  useEffect(() => {
    if (!storeId || !customerToken) return;
    const items = storeData.cart?.items || [];
    // Debounce — wait 800ms after last change before saving
    const timer = setTimeout(() => {
      customerCartAPI.saveCart(storeId, customerToken, items).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [storeData.cart?.items, storeId, customerToken]);

  // ============================================
  // CART FUNCTIONS
  // ============================================
  const addToCart = (product, variationId, sizeId, preset) => {
    // preset (optional, used by Buy again / Book again): { quantity, preferredStaff }
    const addQty = Math.max(1, Math.min(99, parseInt(preset && preset.quantity, 10) || 1));
    setStoreData(prev => {
      const existingItem = prev.cart.items.find(
        item => item.productId === product.id && item.variationId === variationId && item.sizeId === sizeId
      );

      if (existingItem) {
        return {
          ...prev,
          cart: {
            ...prev.cart,
            items: prev.cart.items.map(item =>
              item.id === existingItem.id
                ? { ...item, quantity: item.quantity + addQty }
                : item
            )
          }
        };
      }

      const variation = product.variations?.find(v => v.id === variationId);
      const size = variation?.sizes?.find(s => s.id === sizeId);

      return {
        ...prev,
        cart: {
          ...prev.cart,
          items: [
            ...prev.cart.items,
            {
              id: Date.now(),
              productId: product.id,
              productName: product.name,
              variationName: variation?.name || 'Default',
              sizeLabel: size?.label || '',
              size: size?.size || '',
              unit: size?.unit || '',
              price: parseFloat(size?.price) || 0,
              gstRate: product.gstRate ?? null,
              discount: product.discount || 0,
              quantity: addQty,
              preferredStaff: (preset && preset.preferredStaff) || '',
              image: (() => {
                // Use variation's imageIndex to show correct variant image
                const images = product.images || [];
                if (variation?.imageIndex != null && images[variation.imageIndex]?.url) {
                  return images[variation.imageIndex].url;
                }
                return images[0]?.url || null;
              })(),
              discount: product.discount || 0,
              variationId: variationId,
              sizeId: sizeId,
              // For service stores: size.size = staff name, size.unit = duration (mins)
              // staffName is "All Staff" when the tenant set no specific staff on this row
              staffName: (() => {
                const s = size?.size || '';
                // If it's a number string it's the old format (duration in size field) — no staff name
                return isNaN(parseInt(s)) ? s : 'All Staff';
              })(),
              // Service booking: duration in minutes
              // New format: size.unit holds the numeric duration; size.size holds staff name
              // Legacy format: size.size held the duration as a number string
              duration: (() => {
                const fromUnit = parseInt(size?.unit);
                if (!isNaN(fromUnit) && fromUnit > 0) return fromUnit;
                const fromSize = parseInt(size?.size);
                if (!isNaN(fromSize) && fromSize > 0) return fromSize;
                return product.defaultDuration || 60;
              })(),
              selectedSlots: [], // [{ date, startTime, endTime, staffName }, ...]
              // For "All Staff" service items: per-staff price lookup map
              // staffSizes = [{name, price, duration}] for named staff rows in this variation
              // basePrice = the "All Staff" flat rate (fallback when no named row for a staff)
              staffSizes: (() => {
                const sName = size?.size || '';
                const isAll = isNaN(parseInt(sName)) ? sName === 'All Staff' : true;
                if (!isAll) return null;
                // Named staff rows (not "All Staff") in this variation
                return (variation?.sizes || [])
                  .filter(s => s.size && isNaN(parseInt(s.size)) && s.size !== 'All Staff')
                  .map(s => ({
                    name: s.size,
                    price: parseFloat(s.price) || 0,
                    duration: parseInt(s.unit) || 60,
                  }));
              })(),
              // Base price = the "All Staff" row price, used as fallback for unlisted staff
              basePrice: parseFloat(size?.price) || 0,
            }
          ]
        }
      };
    });
  };

  const removeFromCart = (itemId) => {
    setStoreData(prev => ({
      ...prev,
      cart: {
        ...prev.cart,
        items: prev.cart.items.filter(item => item.id !== itemId)
      }
    }));
  };

  const updateQuantity = (itemId, newQuantity) => {
    if (newQuantity < 1) {
      removeFromCart(itemId);
      return;
    }

    setStoreData(prev => ({
      ...prev,
      cart: {
        ...prev.cart,
        items: prev.cart.items.map(item =>
          item.id === itemId
            ? { ...item, quantity: newQuantity }
            : item
        )
      }
    }));
  };

  const updateSlots = (itemId, slots) => {
    setStoreData(prev => ({
      ...prev,
      cart: {
        ...prev.cart,
        items: prev.cart.items.map(item =>
          item.id === itemId ? { ...item, selectedSlots: slots } : item
        )
      }
    }));
  };

  const updateItemPrice = (itemId, price) => {
    setStoreData(prev => ({
      ...prev,
      cart: {
        ...prev.cart,
        items: prev.cart.items.map(item =>
          item.id === itemId ? { ...item, price } : item
        )
      }
    }));
  };

  const updateItemStaff = (itemId, selectedStaff) => {
    setStoreData(prev => ({
      ...prev,
      cart: {
        ...prev.cart,
        items: prev.cart.items.map(item =>
          item.id === itemId ? { ...item, selectedStaff } : item
        )
      }
    }));
  };

  const getCartTotal = (orderType) => {
    const items = storeData.cart.items;
    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const gst = storeData.cart.enableGST ? subtotal * (storeData.cart.gstRate / 100) : 0;
    const delivery = (orderType === 'dine_in') ? 0 : (storeData.cart.freeDelivery
      ? (subtotal >= storeData.cart.freeDeliveryThreshold ? 0 : storeData.cart.deliveryCharge)
      : storeData.cart.deliveryCharge);
    return {
      subtotal: subtotal.toFixed(2),
      gst: gst.toFixed(2),
      delivery: delivery.toFixed(2),
      total: (subtotal + gst + delivery).toFixed(2)
    };
  };

  const getCartItemCount = () => {
    return storeData.cart.items.reduce((sum, item) => sum + item.quantity, 0);
  };

  // ============================================
  // ADDRESS BOOK FUNCTIONS (shared by Profile tab + Cart/checkout tab)
  // ✅ Real backend calls now — replaces what was previously entirely
  // local browser state, never sent to the backend at all.
  // ============================================
  const mapAddressFromBackend = (a) => ({
    id: a.id,
    label: a.label,
    recipientName: a.recipient_name,
    recipientMobile: a.recipient_mobile,
    addressLine1: a.address_line1,
    addressLine2: a.address_line2,
    city: a.city,
    state: a.state,
    pincode: a.pincode,
    landmark: a.landmark,
    isDefault: a.is_default,
  });

  // ✅ Fetches the customer's real profile (name/email) and address book
  // from the backend — call this once the customer logs in. Replaces the
  // hardcoded "Amit Sharma" sample data every customer used to see.
  const refreshProfile = async () => {
    if (!storeId || !customerToken) return;
    try {
      const result = await customerProfileAPI.getMe(storeId, customerToken);
      if (!result.success) return;
      const { name, email, dateOfBirth, dateOfAnniversary, addresses } = result.data;
      setStoreData(prev => ({
        ...prev,
        profile: {
          ...prev.profile,
          name: name || '',
          email: email || '',
          dateOfBirth: dateOfBirth || '',
          dateOfAnniversary: dateOfAnniversary || '',
          addresses: (addresses || []).map(mapAddressFromBackend),
        },
      }));
    } catch (err) {
      console.error('Failed to refresh profile:', err);
    }
  };

  // Takes any subset of { name, email, dateOfBirth, dateOfAnniversary } — a key left out is kept
  // as-is on the backend, '' clears it. Used both by the Profile tab (name/email) and checkout
  // (dateOfBirth/dateOfAnniversary, filled in once as an optional field, same as a name is).
  const updateProfileInfo = async (fields) => {
    if (!storeId || !customerToken) return { success: false, error: 'Please log in' };
    try {
      const result = await customerProfileAPI.updateMe(storeId, customerToken, fields);
      if (result.success) {
        setStoreData(prev => ({
          ...prev,
          profile: {
            ...prev.profile,
            name: result.data.name || '',
            email: result.data.email || '',
            dateOfBirth: result.data.dateOfBirth || '',
            dateOfAnniversary: result.data.dateOfAnniversary || '',
          },
        }));
        return { success: true };
      }
      return { success: false, error: result.error };
    } catch (err) {
      return { success: false, error: err.message || 'Failed to update profile' };
    }
  };

  const addAddress = async (address) => {
    if (!storeId || !customerToken) return { success: false, error: 'Please log in' };
    try {
      const result = await customerProfileAPI.addAddress(storeId, customerToken, {
        label: address.label,
        recipientName: address.recipientName,
        recipientMobile: address.recipientMobile,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        city: address.city,
        state: address.state,
        pincode: address.pincode,
        landmark: address.landmark,
        isDefault: address.isDefault,
      });
      if (!result.success) return { success: false, error: result.error };

      const newAddress = mapAddressFromBackend(result.data);
      setStoreData(prev => {
        let addresses = [newAddress, ...prev.profile.addresses];
        if (newAddress.isDefault) {
          addresses = addresses.map(a => ({ ...a, isDefault: a.id === newAddress.id }));
        }
        return { ...prev, profile: { ...prev.profile, addresses } };
      });
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message || 'Failed to add address' };
    }
  };

  const updateAddress = async (addressId, updatedFields) => {
    if (!storeId || !customerToken) return { success: false, error: 'Please log in' };
    try {
      const result = await customerProfileAPI.updateAddress(storeId, customerToken, addressId, {
        label: updatedFields.label,
        recipientName: updatedFields.recipientName,
        recipientMobile: updatedFields.recipientMobile,
        addressLine1: updatedFields.addressLine1,
        addressLine2: updatedFields.addressLine2,
        city: updatedFields.city,
        state: updatedFields.state,
        pincode: updatedFields.pincode,
        landmark: updatedFields.landmark,
      });
      if (!result.success) return { success: false, error: result.error };

      setStoreData(prev => ({
        ...prev,
        profile: {
          ...prev.profile,
          addresses: prev.profile.addresses.map(addr =>
            addr.id === addressId ? mapAddressFromBackend(result.data) : addr
          ),
        },
      }));
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message || 'Failed to update address' };
    }
  };

  const deleteAddress = async (addressId) => {
    if (!storeId || !customerToken) return;
    try {
      const result = await customerProfileAPI.deleteAddress(storeId, customerToken, addressId);
      if (!result.success) return;
      setStoreData(prev => {
        const remaining = prev.profile.addresses.filter(addr => addr.id !== addressId);
        return { ...prev, profile: { ...prev.profile, addresses: remaining } };
      });
      // Re-fetch to correctly reflect which address the backend promoted to default
      refreshProfile();
    } catch (err) {
      console.error('Failed to delete address:', err);
    }
  };

  const setDefaultAddress = async (addressId) => {
    if (!storeId || !customerToken) return;
    try {
      const result = await customerProfileAPI.setDefaultAddress(storeId, customerToken, addressId);
      if (!result.success) return;
      setStoreData(prev => ({
        ...prev,
        profile: {
          ...prev.profile,
          addresses: prev.profile.addresses.map(addr => ({
            ...addr,
            isDefault: addr.id === addressId,
          })),
        },
      }));
    } catch (err) {
      console.error('Failed to set default address:', err);
    }
  };

  // ============================================
  // ORDER FUNCTIONS
  // ============================================
  // ✅ Places a REAL order — saves to the database via the backend, using
  // the customer's login token. Replaces the old version which only ever
  // updated local browser state and vanished on refresh; that's also why
  // this is now async and returns {success, order, error} instead of the
  // order object directly, so the checkout screen can show a real success
  // or failure instead of always assuming success after a fixed delay.
  const placeOrder = async ({ address, paymentMethodId, paymentMethodLabel, customerUpiId, orderType, branchId, branchName, deliveryZone, deliveryCost, isScanOrder, walkInCustomerName, walkInCustomerMobile, dineInCustomerName, dineInCustomerMobile, couponCode, discountAmount }) => {
    const items = storeData.cart.items;
    if (items.length === 0) return { success: false, error: 'Your cart is empty' };
    if (!storeId || !customerToken) {
      return { success: false, error: 'Please log in to place an order' };
    }

    const totals = getCartTotal(orderType);
    const orderItems = items.map(item => ({
      name: item.productName,
      weight: `${item.size}${item.unit}`,
      quantity: item.quantity,
      price: item.price,
      total: item.price * item.quantity,
      productId: item.productId,
      variationId: item.variationId,
      sizeId: item.sizeId,
      image: item.image || null,
      selectedSlots: item.selectedSlots || [],
      duration: item.duration || null,
    }));

    try {
      const result = await customerOrderAPI.create(storeId, customerToken, {
        items: orderItems,
        deliveryAddress: address,
        paymentMethod: paymentMethodId,
        customerUpiId,
        orderType: orderType || 'delivery',
        subtotal: parseFloat(totals.subtotal),
        deliveryCharge: deliveryCost !== undefined ? parseFloat(deliveryCost) : parseFloat(totals.delivery),
        taxAmount: parseFloat(totals.gst),
        totalAmount: parseFloat(Math.max(0, totals.total - (discountAmount || 0)).toFixed(2)),
        branchId: branchId || null,
        branchName: branchName || null,
        deliveryZone: deliveryZone || null,
        deliveryCost: deliveryCost !== undefined ? parseFloat(deliveryCost) : parseFloat(totals.delivery),
        ...(isScanOrder ? {
          isScanOrder: true,
          walkInCustomerName: walkInCustomerName || '',
          walkInCustomerMobile: walkInCustomerMobile || null,
        } : {}),
        ...(orderType === 'dine_in' && dineInCustomerName ? {
          dineInCustomerName: dineInCustomerName || '',
          dineInCustomerMobile: dineInCustomerMobile || null,
        } : {}),
        ...(couponCode ? { couponCode, discountAmount: discountAmount || 0 } : {}),
      });

      if (!result.success) {
        // Pass coupon_error flag through so checkout screen can clear the coupon
        return { success: false, error: result.error || 'Failed to place order', coupon_error: result.coupon_error || false };
      }

      const saved = result.data;
      const newOrder = {
        id: saved.order_id,
        uuid: saved.id || null,
        date: new Date(saved.created_at).toISOString().split('T')[0],
        status: saved.status,
        statusText: storeData.storeType === 'service' ? 'Booking Placed' : 'Order Placed',
        items: orderItems,
        subtotal: parseFloat(totals.subtotal),
        gst: parseFloat(totals.gst),
        delivery: parseFloat(totals.delivery),
        total: parseFloat(totals.total),
        paymentMethodId,
        paymentMethodLabel,
        deliveryAddress: formatAddressLine(address),
        recipientName: address?.recipientName || '',
        recipientMobile: address?.recipientMobile || '',
        estimatedDelivery: storeData.orderConfig.showEstimatedDelivery ? '45-60 mins' : null,
        canCancel: storeData.orderConfig.enableCancellation,
      };

      setStoreData(prev => ({
        ...prev,
        orders: [newOrder, ...prev.orders],
        cart: { ...prev.cart, items: [] },
      }));

      // Clear cart from backend after successful order
      customerCartAPI.clearCart(storeId, customerToken).catch(() => {});

      return { success: true, order: newOrder };
    } catch (err) {
      console.error('Failed to place order:', err);
      return { success: false, error: err.message || 'Failed to place order' };
    }
  };

  // ✅ Fetches the customer's real orders from the backend, with whatever
  // current status Store Admin has set — replaces relying on the frozen
  // local copy created at the moment the order was placed. Call this when
  // the Orders tab becomes active.
  const refreshOrders = async () => {
    if (!storeId || !customerToken) return;
    try {
      const result = await customerOrderAPI.getMine(storeId, customerToken);
      if (!result.success) return;

      const mappedOrders = result.data.map(o => ({
        id: o.order_id,
        date: new Date(o.created_at).toISOString().split('T')[0],
        createdAt: o.created_at,
        deliveredAt: o.delivered_at ? new Date(o.delivered_at).toISOString().split('T')[0] : null,
        status: o.status,
        statusText: (storeData.storeType === 'service' ? SERVICE_STATUS_TEXT : ORDER_STATUS_TEXT)[o.status] || o.status,
        items: o.items || [],
        subtotal: parseFloat(o.subtotal || 0),
        gst: parseFloat(o.tax_amount || 0),
        delivery: parseFloat(o.delivery_charge || 0),
        total: parseFloat(o.total_amount),
        paymentMethodId: o.payment_method,
        order_type: o.order_type || 'delivery',
        dine_in_customer_name: o.dine_in_customer_name || null,
        dine_in_customer_mobile: o.dine_in_customer_mobile || null,
        customerName: o.customer_name || null,
        customerPhone: o.customer_phone || null,
        deliveryAddress: formatAddressLine(o.delivery_address),
        recipientName: o.delivery_address?.recipientName || '',
        recipientMobile: o.delivery_address?.recipientMobile || '',
        estimatedDelivery: storeData.orderConfig?.showEstimatedDelivery ? '45-60 mins' : null,
        canCancel: storeData.orderConfig?.enableCancellation && o.status === 'pending',
        courierName: o.courier_name || null,
        trackingNumber: o.tracking_number || null,
        trackingStatus: o.tracking_status || null,
      }));

      setStoreData(prev => ({ ...prev, orders: mappedOrders }));
    } catch (err) {
      console.error('Failed to refresh orders:', err);
    }
  };

  const cancelOrder = (orderId, reason) => {
    setStoreData(prev => ({
      ...prev,
      orders: prev.orders.map(order =>
        order.id === orderId
          ? { ...order, status: 'cancelled', statusText: 'Cancelled', cancelReason: reason || '' }
          : order
      ),
    }));
  };

  return {
    storeData,
    setStoreData,
    addToCart,
    removeFromCart,
    updateQuantity,
    updateSlots,
    updateItemPrice,
    updateItemStaff,
    getCartTotal,
    getCartItemCount,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    refreshProfile,
    updateProfileInfo,
    placeOrder,
    cancelOrder,
    refreshOrders,
  };
};
