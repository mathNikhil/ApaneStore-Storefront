import React, { useState, useEffect, useRef, useCallback } from 'react';
import { isSlowNetwork } from '../../../../utils/network';
import { bannerStart, bannerDone } from '../../../../utils/imageQueue';
import ThumbImg from './ThumbImg';

// Accepts either:
//   image  — legacy single string (backward-compat)
//   images — array of { url } objects OR plain strings (multi-banner)
// Auto-slides when images.length > 1. Static when single.
//
// Image rendering: object-fit: cover — the image file is already cropped server-side
// by Sharp, so we just need it to fill the container. No focal/zoom math needed.
const PreviewBanner = ({
  image,
  images,
  tagline,
  subtitle,
  cta,
  height = 400,
  bgColor = '#1a1a1a',
  showText = true,
  showCta = true,
  textAlignment = 'center',
  textColor = '#FFFFFF',
  textShadow = true,
  primaryColor = '#25D366',
  device = 'desktop',
  fonts = { body: 'Inter' },
}) => {
  // Normalise to array of { url, crop? } objects — skip entries with no url
  const allImages = (() => {
    const raw = (images && images.length > 0) ? images : image ? [image] : [];
    return raw
      .map(item => typeof item === 'string' ? { url: item } : { url: item.url, crop: item.crop || null })
      .filter(item => !!item.url);
  })();

  const isMulti = allImages.length > 1;
  const [activeIdx, setActiveIdx] = useState(0);
  const timerRef = useRef(null);

  // Only the visible slide is downloaded at first; the next one is mounted
  // shortly after, so it is ready before the auto-slide gets to it. Before,
  // every banner image was fetched up front.
  const [slowNet] = useState(isSlowNetwork);
  // Tell the image queue the banner is the first thing to arrive, so product
  // photos wait (at most 3.5s) until its first slide is in.
  const bannerSettled = useRef(true);
  const settleBanner = () => { if (!bannerSettled.current) { bannerSettled.current = true; bannerDone(); } };
  useEffect(() => {
    if (allImages.length === 0) return undefined;
    bannerSettled.current = false;
    bannerStart();
    return settleBanner;
  }, []);
  const [mounted, setMounted] = useState(() => new Set([0]));
  useEffect(() => {
    setMounted(prev => (prev.has(activeIdx) ? prev : new Set(prev).add(activeIdx)));
    if (!isMulti || slowNet) return;
    const t = setTimeout(() => {
      const n = (activeIdx + 1) % allImages.length;
      setMounted(prev => (prev.has(n) ? prev : new Set(prev).add(n)));
    }, 1200);
    return () => clearTimeout(t);
  }, [activeIdx, isMulti, allImages.length]);

  // Auto-slide every 3.5 s when multi-banner
  useEffect(() => {
    if (!isMulti || slowNet) return;
    timerRef.current = setInterval(() => {
      setActiveIdx(prev => (prev + 1) % allImages.length);
    }, 3500);
    return () => clearInterval(timerRef.current);
  }, [isMulti, allImages.length]);

  const goTo = (idx) => {
    clearInterval(timerRef.current);
    setActiveIdx(idx);
    if (isMulti && !slowNet) {
      timerRef.current = setInterval(() => {
        setActiveIdx(prev => (prev + 1) % allImages.length);
      }, 3500);
    }
  };

  const prev = () => goTo((activeIdx - 1 + allImages.length) % allImages.length);
  const next = () => goTo((activeIdx + 1) % allImages.length);

  const getAlignmentClass = () => {
    switch(textAlignment) {
      case 'left': return 'items-start text-left';
      case 'right': return 'items-end text-right';
      default: return 'items-center text-center';
    }
  };

  const headingSizeClass = {
    mobile: 'text-2xl',
    tablet: 'text-3xl',
    desktop: 'text-4xl',
  }[device] || 'text-4xl';

  const subtitleSizeClass = {
    mobile: 'text-sm',
    tablet: 'text-base',
    desktop: 'text-lg',
  }[device] || 'text-lg';

  const currentImage = allImages[activeIdx] || null;
  const containerH = height || 400;

  // The height the tenant sets is the desktop and tablet height. On a phone it is scaled down
  // in proportion to the screen width (a 400 setting gives about 214px on a 390px phone, as before),
  // so a smaller or larger setting still shows on a phone. Before, a fixed 55vw cap hid every
  // setting above about 214px on phones.
  const responsiveHeight = `clamp(120px, calc(${containerH} * 100vw / 730), ${containerH}px)`;

  return (
    <div
      className="relative overflow-hidden mb-6"
      style={{
        height: responsiveHeight,
        backgroundColor: bgColor || '#25D366',
      }}
    >
      {/* Image layer — fade transition between slides */}
      {allImages.map((slide, i) => mounted.has(i) && (
        <SlideImage
          key={slide.url + i}
          slide={slide}
          containerH={containerH}
          opacity={i === activeIdx ? 1 : 0}
          priority={i === 0}
          onSettled={i === 0 ? settleBanner : undefined}
        />
      ))}

      {/* Text + CTA overlay */}
      <div
        className={`absolute inset-0 flex flex-col justify-center p-6 ${getAlignmentClass()}`}
        style={{ zIndex: 2 }}
      >
        {showText && (
          <div
            className="max-w-2xl"
            style={{ textShadow: (currentImage?.url && textShadow) ? '0 1px 2px rgba(0,0,0,0.8)' : 'none' }}
          >
            <h1
              className={`${headingSizeClass} font-bold mb-2`}
              style={{ color: textColor || '#FFFFFF', fontFamily: fonts?.body || 'Inter' }}
            >
              {tagline}
            </h1>
            {subtitle && subtitle.trim() && (
              <p
                className={`${subtitleSizeClass}`}
                style={{ color: textColor || '#FFFFFF', opacity: 0.9 }}
              >
                {subtitle.trim()}
              </p>
            )}
          </div>
        )}
        {showCta && (
          <button
            className="px-8 py-3 rounded-lg font-bold text-white shadow-lg hover:opacity-90 transition-opacity mt-4"
            style={{ backgroundColor: primaryColor || '#25D366' }}
          >
            {cta || 'Shop Now'}
          </button>
        )}
      </div>

      {/* Prev / Next arrows — only for multi */}
      {isMulti && (
        <>
          <button
            onClick={prev}
            className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white rounded-full p-1 transition-all"
            style={{ zIndex: 3 }}
            aria-label="Previous banner"
          >
            <span className="material-symbols-outlined text-lg">chevron_left</span>
          </button>
          <button
            onClick={next}
            className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white rounded-full p-1 transition-all"
            style={{ zIndex: 3 }}
            aria-label="Next banner"
          >
            <span className="material-symbols-outlined text-lg">chevron_right</span>
          </button>

          {/* Dot indicators */}
          <div
            className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5"
            style={{ zIndex: 3 }}
          >
            {allImages.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                className="rounded-full transition-all"
                style={{
                  width: i === activeIdx ? '20px' : '8px',
                  height: '8px',
                  backgroundColor: i === activeIdx ? '#ffffff' : 'rgba(255,255,255,0.5)',
                }}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
        </>
      )}

      {/* No-image fallback (colour bg + text only) */}
      {allImages.length === 0 && (
        <div className={`w-full h-full flex flex-col justify-center p-6 ${getAlignmentClass()}`} style={{ position: 'relative', zIndex: 2 }}>
          {showText && (
            <div className="max-w-2xl">
              <h1 className={`${headingSizeClass} font-bold mb-2`} style={{ color: textColor || '#FFFFFF', fontFamily: fonts?.body || 'Inter' }}>
                {tagline}
              </h1>
              {subtitle && subtitle.trim() && (
                <p className={`${subtitleSizeClass}`} style={{ color: textColor || '#FFFFFF', opacity: 0.9 }}>
                  {subtitle.trim()}
                </p>
              )}
            </div>
          )}
          {showCta && (
            <button
              className="px-8 py-3 rounded-lg font-bold text-white shadow-lg hover:opacity-90 transition-opacity mt-4"
              style={{ backgroundColor: primaryColor || '#25D366' }}
            >
              {cta || 'Shop Now'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// SlideImage: if crop coords saved, CSS-positions the image to show exactly that
// region. Otherwise falls back to object-fit: cover. Original file is never touched.
const SlideImage = ({ slide, containerH, opacity, priority = false, onSettled }) => {
  const containerRef = useRef(null);
  const [containerW, setContainerW] = useState(0);
  const [containerActualH, setContainerActualH] = useState(containerH);
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  // A 960px copy is plenty unless the slide uses a saved crop (its numbers refer
  // to the original picture) or a big retina desktop screen.
  const [useSmall] = useState(() => {
    if (slide.crop || typeof window === 'undefined') return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return Math.min(window.innerWidth || 0, 900) * dpr <= 1000;
  });

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(e => {
      setContainerW(e[0].contentRect.width);
      setContainerActualH(e[0].contentRect.height);
    });
    ro.observe(containerRef.current);
    const rect = containerRef.current.getBoundingClientRect();
    setContainerW(rect.width);
    setContainerActualH(rect.height);
    return () => ro.disconnect();
  }, []);

  const crop = slide.crop;
  let imgStyle;

  const actualH = containerActualH || containerH;

  if (crop && natural.w > 0 && containerW > 0) {
    // Scale crop region to fill the current container (responsive)
    const sc = Math.max(containerW / crop.cropW, actualH / crop.cropH);
    const imgW = natural.w * sc;
    const imgH = natural.h * sc;
    const left = -(crop.cropX * sc) + (containerW - crop.cropW * sc) / 2;
    const top  = -(crop.cropY * sc) + (actualH - crop.cropH * sc) / 2;
    // Sanity-check: if crop would render image entirely off-screen, fall back to cover
    const wouldBeOffScreen = (left + imgW < 0) || (left > containerW) || (top + imgH < 0) || (top > actualH);
    if (wouldBeOffScreen) {
      imgStyle = { position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center', display: 'block', pointerEvents: 'none' };
    } else {
      imgStyle = { position: 'absolute', width: `${imgW}px`, height: `${imgH}px`, left: `${left}px`, top: `${top}px`, pointerEvents: 'none' };
    }
  } else {
    imgStyle = { position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center', display: 'block', pointerEvents: 'none' };
  }

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0, opacity, transition: 'opacity 0.6s ease-in-out', overflow: 'hidden', pointerEvents: 'none' }}>
      <ThumbImg src={slide.url} thumb={useSmall} variant="hero" alt="" draggable={false}
        loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async"
        onLoad={e => { setNatural({ w: e.target.naturalWidth, h: e.target.naturalHeight }); if (onSettled) onSettled(); }}
        onError={() => { if (onSettled) onSettled(); }}
        style={imgStyle} />
    </div>
  );
};

export default PreviewBanner;
