// True when the phone says the connection is slow or the customer turned on
// Data Saver. Used to skip anything that downloads "just in case".
// Browsers that don't report this (Safari, Firefox) count as not slow.
export function isSlowNetwork() {
  try {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return false;
    return !!c.saveData || /^(slow-2g|2g|3g)$/.test(c.effectiveType || '');
  } catch (_) {
    return false;
  }
}
