// The visitor's choice about behaviour tracking. Kept only in this browser.
// 'yes' = they allowed it, 'no' = they refused, null = not asked yet (or the answer is over a year old).
const KEY = 'ae_consent_v1';
const MAX_AGE_MS = 365 * 24 * 3600 * 1000;
const listeners = new Set();

export function getConsent() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (c && (c.v === 'yes' || c.v === 'no') && c.t && Date.now() - c.t < MAX_AGE_MS) return c.v;
  } catch (e) { /* private mode */ }
  return null;
}

export function setConsent(v) {
  try { localStorage.setItem(KEY, JSON.stringify({ v, t: Date.now() })); } catch (e) { /* private mode */ }
  listeners.forEach((fn) => { try { fn(v); } catch (e) { /* ignore */ } });
}

export function onConsentChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
