import React, { useEffect, useState } from 'react';
import { availablePages, pageBySlug, pageHasContent, aboutText, faqItems, profilePagePath } from '../../../../utils/profilePages';

// One store profile page (About, Contact, Returns, ...). Read-only.
const ProfilePageView = ({ slug, data, onBack, onOpenPage }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const profile = (data && data.profile) || {};
  const brand = (data && data.brand) || {};
  const colors = brand.colors || {};
  const fonts = brand.fonts || { heading: 'Inter', body: 'Inter' };
  const storeName = brand.brandName || brand.storeName || '';
  const isService = (data && data.storeType) === 'service';
  const page = pageBySlug(slug);
  const exists = !!page && pageHasContent(page.id, profile);
  const pages = profile.pages || {};
  const allPages = availablePages(profile);
  const faqs = page && page.id === 'faq' ? faqItems(profile) : [];

  useEffect(() => { setMenuOpen(false); }, [slug]);

  // Browser tab title, and FAQ structured data for crawlers that run JavaScript.
  useEffect(() => {
    if (!exists) return undefined;
    const prevTitle = document.title;
    document.title = storeName ? `${page.title} - ${storeName}` : page.title;
    let ld = null;
    if (faqs.length) {
      ld = document.createElement('script');
      ld.type = 'application/ld+json';
      ld.id = 'profile-page-ld';
      ld.text = JSON.stringify({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      }).replace(/</g, '\\u003c');
      document.head.appendChild(ld);
    }
    window.scrollTo(0, 0);
    return () => { document.title = prevTitle; if (ld && ld.parentNode) ld.parentNode.removeChild(ld); };
  }, [exists, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const body = { color: colors.fontBody, fontFamily: fonts.body || 'Inter' };
  const head = { color: colors.fontHeader, fontFamily: fonts.heading || fonts.body || 'Inter' };
  const card = 'rounded-lg border p-4 mb-4';
  const cardStyle = { backgroundColor: colors.background || '#FFFFFF' };
  const addr = (a, c, s, p) => `${a || ''}${c ? ', ' + c : ''}${s ? ', ' + s : ''}${p ? ' - ' + p : ''}`;

  const Back = (
    <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm font-semibold mb-3" style={{ color: colors.primary }}>
      <span className="material-symbols-outlined text-base">arrow_back</span>
      Profile
    </button>
  );

  if (!exists) {
    return (
      <div className="p-4">
        {Back}
        <div className={card} style={cardStyle}>
          <h1 className="font-semibold text-base mb-1" style={head}>Page not available</h1>
          <p className="text-sm" style={body}>This store has not published this page.</p>
        </div>
      </div>
    );
  }

  let content = null;
  if (page.id === 'about') {
    const imgs = Array.isArray(pages.aboutImages) ? pages.aboutImages : [];
    content = (
      <>
        {imgs.length > 0 && (
          <div className={`grid gap-2 mb-4 ${imgs.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {imgs.map((u) => <img key={u} src={u} alt={storeName ? `${storeName} - About us` : 'About us'} loading="lazy" className="w-full rounded-lg object-cover" style={{ maxHeight: 320 }} />)}
          </div>
        )}
        {aboutText(profile) && <p className="text-sm leading-relaxed whitespace-pre-line" style={body}>{aboutText(profile)}</p>}
      </>
    );
  } else if (page.id === 'contact') {
    const branches = (profile.storeLocations || []).filter((l) => l && (isService ? l.name : (l.name && l.address)));
    content = (
      <>
        {(profile.officeNumber || profile.supportEmail || profile.supportTime) && (
          <div className="space-y-2 mb-4 text-sm" style={body}>
            {profile.officeNumber && <div className="flex justify-between gap-3"><span>Phone</span><a href={`tel:${profile.officeNumber.replace(/[^\d+]/g, '')}`} style={{ color: colors.primary }}>{profile.officeNumber}</a></div>}
            {profile.supportEmail && <div className="flex justify-between gap-3"><span>Email</span><a href={`mailto:${profile.supportEmail}`} style={{ color: colors.primary }}>{profile.supportEmail}</a></div>}
            {profile.supportTime && <div className="flex justify-between gap-3"><span>Business hours</span><span>{profile.supportTime}</span></div>}
          </div>
        )}
        {profile.storeAddress && (
          <div className="flex items-start gap-2 pt-3 border-t border-[#e0e3e6]">
            <span className="material-symbols-outlined text-base mt-0.5" style={{ color: colors.primary }}>location_on</span>
            <div>
              <p className="text-sm font-semibold" style={body}>Main Store</p>
              <p className="text-xs mt-0.5" style={body}>{addr(profile.storeAddress, profile.storeCity, profile.storeState, profile.storePincode)}</p>
            </div>
          </div>
        )}
        {branches.map((l) => (
          <div key={l.id} className="flex items-start gap-2 mt-3 pt-3 border-t border-[#e0e3e6]">
            <span className="material-symbols-outlined text-base mt-0.5" style={{ color: colors.primary }}>store</span>
            <div>
              <p className="text-sm font-semibold" style={body}>{l.name}</p>
              <p className="text-xs mt-0.5" style={body}>{addr(l.address, l.city, l.state, l.pincode)}</p>
              {l.phone && <a href={`tel:${String(l.phone).replace(/[^\d+]/g, '')}`} className="text-xs mt-0.5 inline-block" style={{ color: colors.primary }}>{l.phone}</a>}
            </div>
          </div>
        ))}
      </>
    );
  } else if (page.id === 'grievance') {
    const g = pages.grievance || {};
    content = (
      <>
        <div className="space-y-2 mb-4 text-sm" style={body}>
          <div className="flex justify-between gap-3"><span>Name</span><span className="font-semibold">{g.name}</span></div>
          {g.designation && <div className="flex justify-between gap-3"><span>Designation</span><span>{g.designation}</span></div>}
          <div className="flex justify-between gap-3"><span>Email</span><a href={`mailto:${g.email}`} style={{ color: colors.primary }}>{g.email}</a></div>
          {g.phone && <div className="flex justify-between gap-3"><span>Phone</span><a href={`tel:${String(g.phone).replace(/[^\d+]/g, '')}`} style={{ color: colors.primary }}>{g.phone}</a></div>}
          {g.address && <div className="flex justify-between gap-3"><span>Address</span><span className="text-right">{g.address}</span></div>}
        </div>
        {g.note && <p className="text-sm leading-relaxed whitespace-pre-line mb-3" style={body}>{g.note}</p>}
        <p className="text-xs" style={body}>We acknowledge every complaint within 48 hours and aim to resolve it within one month.</p>
      </>
    );
  } else if (page.id === 'faq') {
    content = (
      <div>
        {faqs.map((f) => (
          <details key={f.id || f.q} className="border-b border-[#e0e3e6] py-3 group">
            <summary className="cursor-pointer text-sm font-semibold list-none flex justify-between items-center gap-3" style={head}>
              <span>{f.q}</span>
              <span className="material-symbols-outlined text-base">expand_more</span>
            </summary>
            <p className="text-sm leading-relaxed whitespace-pre-line mt-2" style={body}>{f.a}</p>
          </details>
        ))}
      </div>
    );
  } else {
    const text = page.id === 'returns' ? profile.returnPolicy
      : page.id === 'shipping' ? profile.shippingInfo
      : page.id === 'privacy' ? pages.privacy : pages.terms;
    content = <p className="text-sm leading-relaxed whitespace-pre-line" style={body}>{text}</p>;
  }

  const go = (slug2) => { setMenuOpen(false); onOpenPage(slug2); };
  const navLink = (pg, extra) => {
    const active = pg.id === page.id;
    return (
      <a key={pg.id} href={profilePagePath(pg.slug)} aria-current={active ? 'page' : undefined}
        onClick={(e) => { e.preventDefault(); go(pg.slug); }}
        className={'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ' + (extra || '')}
        style={{ ...body, backgroundColor: active ? (colors.primary || '#25D366') + '1f' : 'transparent', color: active ? colors.primary : body.color, fontWeight: active ? 600 : 400 }}>
        <span className="material-symbols-outlined text-xl">{pg.icon}</span>
        <span className="flex-1">{pg.title}</span>
      </a>
    );
  };

  return (
    <div className="p-4 md:flex md:gap-8 md:items-start">
      {/* Side navigation (tablet and desktop) */}
      <aside className="hidden md:block w-64 shrink-0 sticky" style={{ top: 'calc(var(--store-sticky-top, 0px) + 16px)' }}>
        <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm font-semibold mb-3 px-3" style={{ color: colors.primary }}>
          <span className="material-symbols-outlined text-base">arrow_back</span>
          Profile
        </button>
        <nav aria-label="Store pages" className="rounded-lg border p-2" style={cardStyle}>
          {allPages.map((pg) => navLink(pg))}
        </nav>
      </aside>

      <div className="flex-1 min-w-0">
        {/* Burger menu (mobile) */}
        <div className="md:hidden mb-4 relative">
          <div className="flex items-center gap-2">
            <button type="button" onClick={onBack} aria-label="Back to profile" className="p-1" style={{ color: colors.primary }}>
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <button type="button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-controls="store-pages-menu"
              className="flex-1 flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold"
              style={{ ...cardStyle, ...head }}>
              <span className="truncate">{page.title}</span>
              <span className="material-symbols-outlined">{menuOpen ? 'close' : 'menu'}</span>
            </button>
          </div>
          {menuOpen && (
            <nav id="store-pages-menu" aria-label="Store pages" className="absolute left-0 right-0 mt-2 rounded-lg border p-2 shadow-lg z-30" style={cardStyle}>
              {allPages.map((pg) => navLink(pg))}
            </nav>
          )}
        </div>

        <h1 className="font-semibold text-lg mb-3" style={head}>{page.title}</h1>
        <div className={card} style={cardStyle}>{content}</div>
      </div>
    </div>
  );
};

export default ProfilePageView;
