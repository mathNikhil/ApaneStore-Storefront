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

// Pictures on a profile page. About Us keeps its old key (aboutImages); other pages use pages.pageImages[id].
// Layout is 'top' (default) or 'sides' (left and right).
export function pageImages(id, pages) {
  const p = pages || {};
  const raw = id === 'about' ? p.aboutImages : (p.pageImages && p.pageImages[id]);
  return Array.isArray(raw) ? raw.filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u)).slice(0, 4) : [];
}
export function pageLayout(id, pages) {
  const l = pages && pages.imageLayout && pages.imageLayout[id];
  return l === 'sides' ? 'sides' : 'top';
}
