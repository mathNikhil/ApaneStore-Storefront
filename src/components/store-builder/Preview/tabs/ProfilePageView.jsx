import React, { useEffect } from 'react';
import { pageBySlug, pageHasContent, aboutText, faqItems, pageSections } from '../../../../utils/profilePages';
import { sanitizeRichText } from '../../../../utils/richText';

// One store profile page (About, Contact, Returns, ...). Read-only.
// One paragraph with at most one picture. The picture is shown in full (never cropped).
// placement: top = above the text; left / right = beside the text, text wraps around it.
function SectionBlock({ s, alt, body }) {
  const placement = s.placement === 'left' || s.placement === 'right' ? s.placement : 'top';
  const img = s.image ? (
    <img
      src={s.image}
      alt={alt}
      loading="lazy"
      className={placement === 'top' ? 'block w-full h-auto rounded-lg mb-3' : `h-auto rounded-lg mb-2 ${placement === 'left' ? 'float-left mr-3' : 'float-right ml-3'}`}
      style={placement === 'top' ? undefined : { width: '40%', maxWidth: 280 }}
    />
  ) : null;
  return (
    <div className="flow-root mb-4 last:mb-0">
      {img}
      {s.t ? <p className="text-sm leading-relaxed whitespace-pre-line" style={body} dangerouslySetInnerHTML={{ __html: sanitizeRichText(s.t) }} /> : null}
    </div>
  );
}
function SectionList({ list, alt, body }) {
  return <div>{list.map((s, i) => <SectionBlock key={i} s={s} alt={alt} body={body} />)}</div>;
}

const ProfilePageView = ({ slug, data, onBack, onOpenPage: _unused }) => {
  const profile = (data && data.profile) || {};
  const brand = (data && data.brand) || {};
  const colors = brand.colors || {};
  const fonts = brand.fonts || { heading: 'Inter', body: 'Inter' };
  const storeName = brand.brandName || brand.storeName || '';
  const isService = (data && data.storeType) === 'service';
  const page = pageBySlug(slug);
  const exists = !!page && pageHasContent(page.id, profile);
  const pages = profile.pages || {};
  const faqs = page && page.id === 'faq' ? faqItems(profile) : [];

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

  if (!exists) {
    return (
      <div className={card} style={cardStyle}>
        <h1 className="font-semibold text-base mb-1" style={head}>Page not available</h1>
        <p className="text-sm mb-3" style={body}>This store has not published this page.</p>
        <button type="button" onClick={onBack} className="text-sm font-semibold" style={{ color: colors.primary }}>Back to my profile</button>
      </div>
    );
  }

  const altText = storeName ? `${storeName} - ${page.title}` : page.title;
  let content = null;
  if (page.id === 'about') {
    content = <SectionList list={pageSections('about', profile)} alt={altText} body={body} />;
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
            <div className="mt-2"><SectionBlock s={{ t: f.a, image: /^https?:\/\//i.test(f.image || '') ? f.image : '', placement: f.placement }} alt={altText} body={body} /></div>
          </details>
        ))}
      </div>
    );
  } else {
    content = <SectionList list={pageSections(page.id, profile)} alt={altText} body={body} />;
  }

  return (
    <div>
      <h1 className="font-semibold text-lg mb-3" style={head}>{page.title}</h1>
      <div className={card} style={cardStyle}>{content}</div>
    </div>
  );
};

export default ProfilePageView;
