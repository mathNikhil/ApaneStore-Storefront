import { useMemo } from 'react';
import { useStoreBuilder } from '../../../Context/StoreBuilderContext';

// Builds the object the storefront preview reads from the store builder's
// context. This is the exact mapping FinalStorePreview always used, moved
// here so the side-by-side preview and the full-page preview cannot drift
// apart. Nothing about what is mapped has changed.
export const useBuilderData = () => {
    const {
        brandData,
        productData,
        cartData,
        paymentData,
        addressData,
        orderData,
        profileData,
        returnData,
        uploadedImages,
        storeType,
        rentalData,
    } = useStoreBuilder();

    return useMemo(() => ({
        brand: {
            brandName: brandData.brandName || '',
            tagline: brandData.tagline || '',
            logo: brandData.logoUrl || null,
            banner: brandData.bannerUrl || null,
            colors: brandData.brandColors || {
                primary: '#25D366',
                secondary: '#111B21',
                tertiary: '#008069',
                element: '#F0F2F5',
                background: '#FFFFFF',
                button: '#25D366',
                buttonLabel: '#005523',
                font: '#191C1E',
            },
            fonts: {
                heading: brandData.bodyFont || brandData.headingFont || 'Inter',
                body: brandData.bodyFont || 'Inter',
            },
            baseFontSize: brandData.baseFontSize || '16px',
            navTabs: brandData.navTabs || null,
        },
        products: {
            categories: productData.categories || [],
            enableImageZoom: productData.enableImageZoom || false,
            categoryImageShape: productData.categoryImageShape || 'circle',
            categoryImageSize: productData.categoryImageSize || 'S',
            listingLayout: productData.listingLayout || 'classic',
            autoSlideProductImages: productData.autoSlideProductImages || false,
            addToCartLabel: productData.addToCartLabel || 'Add to Cart',
            banner: {
                image: productData.banner?.image || null,
                tagline: productData.banner?.tagline || '',
                subtitle: productData.banner?.subtitle || '',
                cta: productData.banner?.cta || 'Shop Now',
                height: productData.banner?.height || 400,
                bgColor: productData.banner?.bgColor || '#25D366',
                showCta: productData.banner?.showCta !== undefined ? productData.banner.showCta : true,
                showText: productData.banner?.showText !== undefined ? productData.banner.showText : true,
                textAlignment: productData.banner?.textAlignment || 'center',
                textColor: productData.banner?.textColor || '#FFFFFF',
                textShadow: productData.banner?.textShadow !== undefined ? productData.banner.textShadow : true,
            },
        },
        cart: cartData || {},
        payment: paymentData || {},
        address: addressData || {},
        order: orderData || {},
        profile: profileData || {},
        return: returnData || {},
        images: uploadedImages || {},
        storeType: storeType || 'product',
        booking: productData.bookingSettings || {},
        rental: rentalData || {},
    }), [productData, brandData, cartData, paymentData, addressData, orderData, profileData, returnData, uploadedImages, storeType, rentalData]);
};

export default useBuilderData;
