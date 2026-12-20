import { getConsent, onConsentChange } from './consent';
// Microsoft Clarity for the live storefront. Exactly ONE Clarity project can run on a page, so:
//  - a store that connected its own project reports to that project (the tenant opens it from their store admin)
//  - every other store reports to the platform project
// Only a validated project ID is ever used, and the tag is built here, never pasted from a tenant.
const PLATFORM_ID = 'y7qmgixs70';
const ID_RE = /^[a-z0-9]{8,12}$/;

let loaded = false;

export function initClarity(tenantId, subdomain) {
  if (typeof window === 'undefined') return;
  // Clarity records behaviour, so it starts only after the visitor allowed it (and stops listening if they take it back).
  if (getConsent() === 'yes') { load(tenantId, subdomain); return; }
  if (waiting) return;
  waiting = true;
  onConsentChange((v) => {
    if (v === 'yes') load(tenantId, subdomain);
    else if (loaded && typeof window.clarity === 'function') { try { window.clarity('consent', false); } catch (e) { /* ignore */ } }
  });
}

let waiting = false;
function load(tenantId, subdomain) {
  if (loaded) { try { if (typeof window.clarity === 'function') window.clarity('consent'); } catch (e) { /* ignore */ } return; }
  const id = typeof tenantId === 'string' && ID_RE.test(tenantId) ? tenantId : PLATFORM_ID;
  loaded = true;
  try {
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', id);
    // Lets you filter recordings by store inside the platform project.
    if (subdomain) window.clarity('set', 'store', String(subdomain));
  } catch (e) { /* analytics must never break the store */ }
}
