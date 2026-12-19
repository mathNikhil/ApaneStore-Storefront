// Store profile pages (About, Contact, Returns, ...), each with its own link.
//
// URL shape:  /profile/<slug>      e.g. /profile/about-us
// A page exists only when the tenant filled it in (Step 7). Contact and About
// are required in the builder, the rest are optional.

export const PROFILE_PAGES = [
  { id: 'about',     slug: 'about-us',        title: 'About Us',                              icon: 'info' },
  { id: 'contact',   slug: 'contact-us',      title: 'Contact Us',                            icon: 'call' },
  { id: 'returns',   slug: 'returns-refunds', title: 'Returns, Exchange, Refund & Cancellation', icon: 'assignment_return' },
  { id: 'shipping',  slug: 'shipping',        title: 'Shipping Information',                  icon: 'local_shipping' },
  { id: 'privacy',   slug: 'privacy-policy',  title: 'Privacy Policy',                        icon: 'lock' },
  { id: 'terms',     slug: 'terms',           title: 'Terms & Conditions',                    icon: 'gavel' },
  { id: 'grievance', slug: 'grievance',       title: 'Grievance Officer',                     icon: 'support_agent' },
  { id: 'faq',       slug: 'faq',             title: 'FAQ',                                   icon: 'help' },
];

// Shown by the preview when a store has no About text yet. Not a real page.
export const PLACEHOLDER_ABOUT = 'We help small businesses create their own e-commerce stores easily.';

const has = (v) => typeof v === 'string' && v.trim().length > 0;

export function aboutText(profile) {
  const t = profile && profile.aboutUs;
  return has(t) && t.trim() !== PLACEHOLDER_ABOUT ? t.trim() : '';
}

export function faqItems(profile) {
  const list = profile && profile.pages && Array.isArray(profile.pages.faq) ? profile.pages.faq : [];
  return list.filter((f) => f && has(f.q) && has(f.a));
}

export function pageHasContent(id, profile) {
  const p = profile || {};
  const pages = p.pages || {};
  switch (id) {
    case 'about': return !!aboutText(p) || (Array.isArray(pages.aboutImages) && pages.aboutImages.length > 0);
    case 'contact': return has(p.officeNumber) || has(p.supportEmail) || has(p.storeAddress)
      || (Array.isArray(p.storeLocations) && p.storeLocations.some((l) => l && has(l.name)));
    case 'returns': return has(p.returnPolicy);
    case 'shipping': return has(p.shippingInfo);
    case 'privacy': return has(pages.privacy);
    case 'terms': return has(pages.terms);
    case 'grievance': return !!(pages.grievance && has(pages.grievance.name) && has(pages.grievance.email));
    case 'faq': return faqItems(p).length > 0;
    default: return false;
  }
}

export function availablePages(profile) {
  return PROFILE_PAGES.filter((pg) => pageHasContent(pg.id, profile));
}

export function pageBySlug(slug) {
  return PROFILE_PAGES.find((pg) => pg.slug === slug) || null;
}

export const profilePagePath = (slug) => `/profile/${slug}`;

// Slug from a pathname, or null. /profile (no slug) is the normal profile tab.
export function parseProfileSlug(pathname = window.location.pathname) {
  const m = pathname.match(/^\/profile\/([^/?#]+)/);
  if (!m) return null;
  try { return decodeURIComponent(m[1]).replace(/\/+$/, ''); } catch (_) { return m[1]; }
}

// ---- Page sections: each paragraph can carry ONE picture, placed top, left or right. ----
// Saved in profile.pages.sections[id] = [{ t, image, placement }]. The plain text fields
// (aboutUs, returnPolicy, shippingInfo, pages.privacy, pages.terms) are kept in sync with
// the paragraphs, so SEO and every older reader keep working. If someone changes the plain
// text without the sections (old data, AI writer), the sections are rebuilt from the text.
export const SECTION_PLACEMENTS = ['top', 'left', 'right'];
export const SECTION_TEXT_PAGES = ['about', 'returns', 'shipping', 'privacy', 'terms'];

const legacyText = (id, profile) => {
  const p = profile || {};
  const pages = p.pages || {};
  switch (id) {
    case 'about': return aboutText(p);
    case 'returns': return has(p.returnPolicy) ? p.returnPolicy.trim() : '';
    case 'shipping': return has(p.shippingInfo) ? p.shippingInfo.trim() : '';
    case 'privacy': return has(pages.privacy) ? pages.privacy.trim() : '';
    case 'terms': return has(pages.terms) ? pages.terms.trim() : '';
    default: return '';
  }
};
export const splitParagraphs = (text) => String(text || '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
const okUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : '');
const okPlacement = (v) => (SECTION_PLACEMENTS.indexOf(v) >= 0 ? v : 'top');
const joinText = (list) => list.map((s) => String((s && s.t) || '').trim()).filter(Boolean).join('\n\n');

// Sections for the editor (empty paragraphs are kept, there is always at least one).
export function editorSections(id, profile) {
  const text = legacyText(id, profile);
  const pages = (profile && profile.pages) || {};
  const saved = pages.sections && pages.sections[id];
  if (Array.isArray(saved) && saved.length && joinText(saved) === splitParagraphs(text).join('\n\n')) {
    return saved.map((s) => ({ t: String((s && s.t) || ''), image: okUrl(s && s.image), placement: okPlacement(s && s.placement) }));
  }
  const paras = splitParagraphs(text);
  const old = id === 'about' && Array.isArray(pages.aboutImages) ? pages.aboutImages : [];
  const list = paras.map((t, i) => ({ t, image: okUrl(old[i]), placement: 'top' }));
  return list.length ? list : [{ t: '', image: '', placement: 'top' }];
}
// Sections for showing on the store (text and/or picture, nothing empty).
export function pageSections(id, profile) {
  return editorSections(id, profile).filter((s) => has(s.t) || s.image).map((s) => ({ ...s, t: s.t.trim() }));
}
export function sectionsToText(list) { return joinText(list); }

// Kept so older builds of the removed PageImagesField keep compiling. Not used any more.
export const pageImages = () => [];
export const pageLayout = () => 'top';
