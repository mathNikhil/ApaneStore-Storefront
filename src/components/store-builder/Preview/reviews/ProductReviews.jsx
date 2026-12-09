import React, { useEffect, useState } from 'react';
import { useReviews, reviewColors } from './ReviewsContext';
import { StarRow } from './Stars';

const PAGE = 10;

// Customer reviews for one product. Shown at the bottom of the product popup.
// Reviews come from real buyers only; the store cannot hide them.
const ProductReviews = ({ productId }) => {
  const ctx = useReviews();
  const c = reviewColors(ctx.colors);
  const [state, setState] = useState({ loading: true, summary: { average: 0, count: 0 }, reviews: [], enabled: true, error: false });
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (!ctx.enabled || productId === undefined || productId === null) return undefined;
    let dead = false;
    setState((s) => ({ ...s, loading: true, error: false }));
    fetch(`${ctx.apiBase}/api/store/${ctx.storeId}/reviews/product/${encodeURIComponent(productId)}?limit=${PAGE}`)
      .then((r) => r.json())
      .then((j) => {
        if (dead) return;
        if (j && j.success) setState({ loading: false, error: false, ...j.data });
        else setState((s) => ({ ...s, loading: false, error: true }));
      })
      .catch(() => { if (!dead) setState((s) => ({ ...s, loading: false, error: true })); });
    return () => { dead = true; };
  }, [ctx.enabled, ctx.apiBase, ctx.storeId, productId]);

  const loadMore = async () => {
    setMore(true);
    try {
      const r = await fetch(`${ctx.apiBase}/api/store/${ctx.storeId}/reviews/product/${encodeURIComponent(productId)}?limit=${PAGE}&offset=${state.reviews.length}`);
      const j = await r.json();
      if (j && j.success) setState((s) => ({ ...s, reviews: [...s.reviews, ...j.data.reviews], summary: j.data.summary }));
    } catch (e) { /* leave the list as it is */ }
    setMore(false);
  };

  if (!ctx.enabled) return null;
  // Store stopped collecting reviews: keep showing the ones already given, hide the empty box.
  if (!state.loading && !state.error && state.enabled === false && state.summary.count === 0) return null;

  const { summary, reviews } = state;
  return (
    <section style={{ borderTop: `1px solid ${c.border}`, padding: '16px', color: c.body }} aria-label="Customer reviews">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: c.head }}>Customer reviews</h4>
        {summary.count > 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <StarRow value={summary.average} size={14} />
            <strong style={{ color: c.head }}>{summary.average.toFixed(1)}</strong>
            <span>· {summary.count} {summary.count === 1 ? 'review' : 'reviews'}</span>
          </span>
        )}
      </div>

      {state.loading && <p style={{ fontSize: 12, margin: '10px 0 0' }}>Loading reviews…</p>}
      {!state.loading && state.error && <p style={{ fontSize: 12, margin: '10px 0 0' }}>Reviews could not be loaded right now.</p>}
      {!state.loading && !state.error && reviews.length === 0 && state.enabled !== false && (
        <p style={{ fontSize: 12, margin: '10px 0 0' }}>No reviews yet. Customers who have received this product can leave one from My Orders.</p>
      )}

      {reviews.map((r) => (
        <article key={r.id} style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${c.border}80` }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: c.head }}>{r.name}</span>
            <span style={{ fontSize: 11 }}>{new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          </div>
          <div style={{ marginTop: 4 }}><StarRow value={r.rating} size={13} /></div>
          {r.criteria && r.criteria.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {r.criteria.map((k) => (
                <span key={k.label} style={{ fontSize: 10, border: `1px solid ${c.border}`, borderRadius: 999, padding: '2px 8px' }}>
                  {k.label} {k.rating}/5
                </span>
              ))}
            </div>
          )}
          {r.comment && <p style={{ fontSize: 13, margin: '8px 0 0', whiteSpace: 'pre-line', color: c.head, wordBreak: 'break-word' }}>{r.comment}</p>}
        </article>
      ))}

      {reviews.length < summary.count && (
        <button type="button" onClick={loadMore} disabled={more}
          style={{ marginTop: 14, background: 'none', border: `1px solid ${c.border}`, borderRadius: 8, padding: '7px 14px', fontSize: 12, fontWeight: 600, color: c.head, cursor: 'pointer' }}>
          {more ? 'Loading…' : 'Show more reviews'}
        </button>
      )}
    </section>
  );
};

// Small "Reviews" link for product cards where the picture pop-up is switched off.
export const ReviewsLink = ({ onOpen, productId }) => {
  const ctx = useReviews();
  const [has, setHas] = useState(false);
  const accepting = ctx.accepting !== false;
  useEffect(() => {
    if (!ctx.enabled || accepting || productId === undefined || productId === null) return undefined;
    let dead = false;
    fetch(`${ctx.apiBase}/api/store/${ctx.storeId}/reviews/product/${encodeURIComponent(productId)}?limit=1`)
      .then((r) => r.json())
      .then((j) => { if (!dead && j && j.success) setHas(j.data.summary.count > 0); })
      .catch(() => {});
    return () => { dead = true; };
  }, [ctx.enabled, accepting, ctx.apiBase, ctx.storeId, productId]);
  if (!ctx.enabled || (!accepting && !has)) return null;
  const c = reviewColors(ctx.colors);
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }}
      style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontSize: 11, fontWeight: 600, color: c.primary, display: 'inline-flex', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
      <span aria-hidden="true">★</span> Reviews
    </button>
  );
};

export default ProductReviews;
