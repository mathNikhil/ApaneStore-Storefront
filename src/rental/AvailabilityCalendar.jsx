// Month calendar for the rent form: shows which days are taken, tap a start day then an end day.
// Only dates are shown, never who booked. The exact check still happens on the server when the price is asked.
import React, { useEffect, useMemo, useState } from 'react';
import { rentalApi } from './rentalApi';

const IST = 5.5 * 3600000, DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
// day number (days since epoch in IST) <-> yyyy-mm-dd
const dnOf = (ms) => Math.floor((ms + IST) / DAY);
const dnToYmd = (dn) => { const d = new Date(dn * DAY); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const ymdToDn = (s) => { const [y, m, d] = s.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / DAY); };

// 'free' | 'part' | 'full' for one IST day, from busy intervals [startMs,endMs]
export function dayState(dn, busy) {
  const a = dn * DAY - IST, b = a + DAY;
  let covered = 0, touched = false;
  for (const [s, e] of busy) { const lo = Math.max(a, s), hi = Math.min(b, e); if (hi > lo) { covered += hi - lo; touched = true; } }
  if (!touched) return 'free';
  return covered >= DAY - 60000 ? 'full' : 'part';
}

export default function AvailabilityCalendar({ storeId, productId, variantKey, quantity, startDate, endDate, onPick, color = '#006d2f', refreshKey = 0 }) {
  const [busy, setBusy] = useState(null); // null loading, [] none
  const [noUnits, setNoUnits] = useState(false);
  const todayDn = dnOf(Date.now());
  const [month, setMonth] = useState(() => { const d = new Date(Date.now() + IST); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  const [open, setOpen] = useState(true);
  const [pickingEnd, setPickingEnd] = useState(false);

  useEffect(() => {
    let alive = true;
    rentalApi.slots(storeId, { productId, variantKey: variantKey || '', quantity: String(quantity || 1), days: '120' })
      .then((r) => { if (!alive) return; setNoUnits(!!r.noUnits); setBusy((r.busy || []).map(([a, b]) => [new Date(a).getTime(), new Date(b).getTime()])); })
      .catch(() => { if (alive) setBusy([]); }); // calendar is a help; the quote is still the final check
    return () => { alive = false; };
  }, [storeId, productId, variantKey, quantity, refreshKey]);

  const cells = useMemo(() => {
    const first = Math.floor(Date.UTC(month.y, month.m, 1) / DAY);
    const lead = new Date(first * DAY).getUTCDay();
    const n = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
    const out = []; for (let i = 0; i < lead; i++) out.push(null);
    for (let i = 0; i < n; i++) out.push(first + i);
    return out;
  }, [month]);

  const sDn = startDate ? ymdToDn(startDate) : null, eDn = endDate ? ymdToDn(endDate) : null;
  const click = (dn, st) => {
    if (dn < todayDn || st === 'full') return;
    if (!pickingEnd || sDn == null || dn < sDn) { onPick({ start: dnToYmd(dn), end: dnToYmd(dn) }); setPickingEnd(true); return; }
    onPick({ start: dnToYmd(sDn), end: dnToYmd(dn) }); setPickingEnd(false);
  };
  const title = new Date(Date.UTC(month.y, month.m, 1)).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const step = (d) => setMonth((p) => { const x = new Date(Date.UTC(p.y, p.m + d, 1)); return { y: x.getUTCFullYear(), m: x.getUTCMonth() }; });
  const list = busy || [];

  return (
    <div className="rounded-xl border border-gray-200 p-2 mb-3" data-testid="avail-cal">
      <button type="button" className="w-full flex items-center justify-between text-sm font-medium px-1 py-1" onClick={() => setOpen(o => !o)}>
        <span>Check available dates</span><span className="text-gray-400">{open ? '−' : '+'}</span>
      </button>
      {open && (noUnits
        ? <p className="text-sm text-red-600 px-1 pb-1" data-testid="avail-nounits">This option is not available to rent right now.</p>
        : <>
          <div className="flex items-center justify-between px-1 mb-1">
            <button type="button" aria-label="Previous month" className="px-2 text-lg" onClick={() => step(-1)}>‹</button>
            <span className="text-sm font-medium">{title}</span>
            <button type="button" aria-label="Next month" className="px-2 text-lg" onClick={() => step(1)}>›</button>
          </div>
          <div className="grid grid-cols-7 text-center text-[10px] text-gray-400 mb-1">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((dn, i) => {
              if (dn == null) return <span key={'e' + i} />;
              const st = dayState(dn, list), past = dn < todayDn;
              const inRange = sDn != null && eDn != null && dn >= sDn && dn <= eDn;
              const edge = dn === sDn || dn === eDn;
              const style = edge ? { background: color, color: '#fff' } : inRange ? { background: color + '22' } : st === 'full' ? { background: '#fee2e2', color: '#b91c1c', textDecoration: 'line-through' } : st === 'part' ? { background: '#fef3c7' } : {};
              return (
                <button key={dn} type="button" disabled={past || st === 'full'} data-testid={`cal-${dnToYmd(dn)}`} data-state={past ? 'past' : st}
                  onClick={() => click(dn, st)} className="h-8 text-xs rounded disabled:cursor-not-allowed" style={{ ...style, opacity: past ? 0.3 : 1 }}>
                  {new Date(dn * DAY).getUTCDate()}
                </button>);
            })}
          </div>
          <div className="flex gap-3 mt-2 px-1 text-[10px] text-gray-500 flex-wrap">
            <span><i className="inline-block w-2.5 h-2.5 rounded-sm align-middle mr-1 border border-gray-300" />Free</span>
            <span><i className="inline-block w-2.5 h-2.5 rounded-sm align-middle mr-1" style={{ background: '#fef3c7' }} />Some hours taken</span>
            <span><i className="inline-block w-2.5 h-2.5 rounded-sm align-middle mr-1" style={{ background: '#fee2e2' }} />Not available</span>
          </div>
          <p className="text-[11px] text-gray-500 px-1 mt-1">{pickingEnd ? 'Now tap the day you will return it.' : 'Tap the day you want it, then the day you return it. Set the times below.'}</p>
        </>)}
    </div>
  );
}
