// Plain words for the booked time and the return time (India time), shown above the price.
export function durationText(hours) {
  const h = Math.max(1, Math.round(Number(hours) || 0)), d = Math.floor(h / 24), r = h % 24;
  return [d ? `${d} day${d > 1 ? 's' : ''}` : '', r ? `${r} hour${r > 1 ? 's' : ''}` : ''].filter(Boolean).join(' ');
}
export function returnBy(iso) {
  try {
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(new Date(iso));
  } catch (e) { return ''; }
}
