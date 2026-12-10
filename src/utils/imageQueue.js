// Loads photos in the order the customer sees them: the top banner first, then
// the product cards from top to bottom (a few at a time), then each card's
// second photo. Without this, every image starts at once and shares a slow
// connection, so the banner finishes no sooner than a photo far down the page.
//
// Safety: nothing here can block images for long. A banner is waited for at
// most 3.5s, and every turn is handed back after 6s even if the photo never
// finishes.
import { useState, useEffect, useRef } from 'react';

const MAX_PARALLEL = 3;
const BANNER_WAIT_MS = 3500;
const HOLD_MS = 6000;

let bannersPending = 0;
let gateForcedOpen = false;
let gateTimer = null;
let active = 0;
let seq = 0;
const waiting = [];

const gateOpen = () => bannersPending === 0 || gateForcedOpen;

function pump() {
  while (active < MAX_PARALLEL && waiting.length && gateOpen()) {
    waiting.sort((a, b) => a.rank - b.rank || a.seq - b.seq);
    const t = waiting.shift();
    active++;
    t.active = true;
    t.timer = setTimeout(() => finish(t), HOLD_MS);
    try { t.start(); } catch (_) { /* never let a bad callback stall the queue */ }
  }
  if (waiting.length && !gateOpen() && !gateTimer) {
    gateTimer = setTimeout(() => { gateForcedOpen = true; gateTimer = null; pump(); }, BANNER_WAIT_MS);
  }
}

function finish(t) {
  if (!t.active) return;
  t.active = false;
  clearTimeout(t.timer);
  active--;
  pump();
}

export function bannerStart() {
  bannersPending++;
  gateForcedOpen = false;
}

export function bannerDone() {
  if (bannersPending > 0) bannersPending--;
  if (bannersPending === 0 && gateTimer) { clearTimeout(gateTimer); gateTimer = null; }
  pump();
}

function takeTicket(rank, start) {
  const t = { rank, seq: seq++, start, active: false, timer: null };
  waiting.push(t);
  pump();
  return {
    done: () => finish(t),
    cancel: () => {
      const i = waiting.indexOf(t);
      if (i >= 0) waiting.splice(i, 1);
      finish(t);
    },
  };
}

// Lower rank = earlier. Returns { granted, release }.
export function useImageTicket(rank, enabled) {
  const [granted, setGranted] = useState(false);
  const ticket = useRef(null);
  useEffect(() => {
    if (enabled && !ticket.current) ticket.current = takeTicket(rank, () => setGranted(true));
  }, [enabled, rank]);
  useEffect(() => () => { if (ticket.current) ticket.current.cancel(); }, []);
  return { granted, release: () => { if (ticket.current) ticket.current.done(); } };
}
