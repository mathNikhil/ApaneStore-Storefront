// Product photos are stored at up to 800px. Cards only need ~480px, so the
// server keeps a smaller copy next to each one: product_main_123.jpg ->
// product_main_123_480.webp. Same photo, right size for the slot.
export const THUMB_W = 480;

export function thumbUrl(url) {
  if (typeof url !== 'string') return null;
  const m = url.match(/^(.*\/uploads\/tenants\/.*\/product_(?:main|gallery)_\d{10,})\.(?:jpe?g|png|webp)(\?.*)?$/i);
  return m ? `${m[1]}_${THUMB_W}.webp${m[2] || ''}` : null;
}
