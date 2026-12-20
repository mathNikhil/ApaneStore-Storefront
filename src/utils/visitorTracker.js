// The store's own visitor analytics, storefront side.
//  - Every page load sends ONE anonymous "landing" hit (device and browser are read by the server; here we only send
//    where the visitor came from). No cookie, no ID.
//  - Pages seen, time on each page and add-to-cart/checkout are sent ONLY after the visitor allowed it (utils/consent.js),
//    tagged with a random session ID that lives in this tab only.
// Analytics must never break or slow the shop: everything is wrapped, and sending is fire-and-forget.
import { API_BASE_URL } from '../services/api';
import { getConsent, onConsentChange } from './consent';

const URL_COLLECT = `${API_BASE_URL}/api/public/analytics/collect`;
const FLUSH_EVERY_MS = 30000;

let host = null;
let started = false;
let base = null;      // { key, pid, pn } from the page the visitor is on
let override = null;  // 'checkout' while the checkout screen is open
let seg = null;       // the page currently being timed
let acc = 0;          // visible seconds not sent yet
let since = null;     // when the tab last became visible
let timer = null;

const consented = () => getConsent() === 'yes';

function sessionId() {
  try {
    let s = sessionStorage.getItem('ae_sid');
    if (!s) {
      const a = new Uint8Array(12);
      (window.crypto || window.msCrypto).getRandomValues(a);
      s = Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
      sessionStorage.setItem('ae_sid', s);
    }
    return s;
  } catch (e) { return null; }
}

function send(payload) {
  try {
    const body = JSON.stringify({ h: host, ...payload });
    if (navigator.sendBeacon && navigator.sendBeacon(URL_COLLECT, new Blob([body], { type: 'text/plain' }))) return;
    fetch(URL_COLLECT, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, keepalive: true, credentials: 'omit' }).catch(() => {});
  } catch (e) { /* never break the shop */ }
}

function currentPage() {
  if (override) return { key: override, pid: null, pn: null };
  return base;
}

function flush() {
  if (!seg || !consented()) return;
  const now = Date.now();
  if (since) { acc += (now - since) / 1000; since = document.visibilityState === 'visible' ? now : null; }
  const secs = Math.floor(acc);
  if (secs < 1) return;
  acc -= secs;
  const s = sessionId();
  if (!s) return;
  send({ t: 'page', c: 1, sid: s, pg: seg.key, pid: seg.pid, pn: seg.pn, sec: secs, nv: 0 });
}

function syncPage() {
  const p = currentPage();
  if (!p || !consented()) { if (seg) { flush(); seg = null; } return; }
  if (seg && seg.key === p.key && seg.pid === p.pid) return;
  flush();
  seg = { key: p.key, pid: p.pid || null, pn: p.pn || null };
  acc = 0;
  since = document.visibilityState === 'visible' ? Date.now() : null;
  const s = sessionId();
  if (s) send({ t: 'page', c: 1, sid: s, pg: seg.key, pid: seg.pid, pn: seg.pn, sec: 0, nv: 1 });
}

export function initVisitorTracker(lookupKey) {
  if (started || typeof window === 'undefined') return;
  try {
    const h = window.location.hostname;
    if (!lookupKey || h === 'localhost' || h === '127.0.0.1') return;
    if (window.self !== window.top) return;            // builder previews and embeds are not real visitors
    if (window.location.pathname === '/staff') return;  // the shop's own staff counter
    started = true;
    host = String(lookupKey).toLowerCase();

    const q = new URLSearchParams(window.location.search);
    const ok = consented();
    send({
      t: 'landing', c: ok ? 1 : 0, sid: ok ? sessionId() : undefined,
      r: document.referrer || '',
      u: { s: q.get('utm_source') || '', m: q.get('utm_medium') || '', c: q.get('utm_campaign') || '' },
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { flush(); since = null; } else if (seg) { since = Date.now(); }
    });
    window.addEventListener('pagehide', () => { flush(); since = null; });
    timer = setInterval(flush, FLUSH_EVERY_MS);
    onConsentChange(() => { if (!consented()) { flush(); seg = null; try { sessionStorage.removeItem('ae_sid'); } catch (e) { /* ignore */ } } syncPage(); });
    syncPage();
  } catch (e) { /* never break the shop */ }
}

// Called by the storefront whenever the page the visitor is on changes.
export function setTrackedPage(key, pid, pn) {
  base = { key, pid: pid || null, pn: pn || null };
  if (started) syncPage();
}

// The checkout screen sits inside the cart; it asks to be counted as its own page.
export function setCheckoutOpen(open) {
  override = open ? 'checkout' : null;
  if (started) {
    if (open) trackEvent('checkout');
    syncPage();
  }
}

export function trackEvent(ev, pid) {
  if (!started || !consented()) return;
  const s = sessionId();
  if (s) send({ t: 'event', c: 1, sid: s, ev, pid: pid ? String(pid) : undefined });
}
