import React, { useEffect, useState } from 'react';
import { useReviews, reviewColors } from './ReviewsContext';
import { StarInput } from './Stars';

const SHOW_FIRST = 3;

// Shown at the top of My Orders: delivered items the customer can review now
// (the backend only lists them once the store's waiting time after delivery has
// passed). Tapping a star opens the review form with that rating filled in.
const RateYourPurchases = ({ customerToken }) => {
  const ctx = useReviews();
  const c = reviewColors(ctx.colors);
  const [form, setForm] = useState({ loading: true, items: [], criteria: [], requireComment: false, enabled: false });
  const [open, setOpen] = useState(null);       // { item, rating }
  const [all, setAll] = useState(false);
  const [thanks, setThanks] = useState(false);

  const base = `${ctx.apiBase}/api/store/${ctx.storeId}/reviews`;

  useEffect(() => {
    if (!ctx.enabled || ctx.accepting === false || !customerToken) return undefined;
    let dead = false;
    fetch(`${base}/eligible`, { headers: { Authorization: `Bearer ${customerToken}` } })
      .then((r) => r.json())
      .then((j) => { if (!dead && j && j.success) setForm({ loading: false, ...j.data }); else if (!dead) setForm((s) => ({ ...s, loading: false })); })
      .catch(() => { if (!dead) setForm((s) => ({ ...s, loading: false })); });
    return () => { dead = true; };
  }, [ctx.enabled, customerToken, base]);

  if (!ctx.enabled || ctx.accepting === false || !customerToken || !form.enabled) return null;
  if (form.items.length === 0 && !thanks) return null;

  const shown = all ? form.items : form.items.slice(0, SHOW_FIRST);

  return (
    <div style={{ border: `1px solid ${c.border}`, borderRadius: 12, padding: 14, marginBottom: 16, background: c.bg }}>
      <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: c.head }}>Tell us about your purchases</p>
      <p style={{ margin: '2px 0 10px', fontSize: 12, color: c.body }}>Your review helps other customers decide.</p>

      {thanks && (
        <p style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 600, color: c.primary }}>Thank you, your review is live on the product page.</p>
      )}

      {shown.map((it) => (
        <div key={`${it.orderId}|${it.productId}`} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: `1px solid ${c.border}80` }}>
          <div style={{ width: 48, height: 48, borderRadius: 8, overflow: 'hidden', background: '#f2f4f7', flexShrink: 0 }}>
            {it.image && <img src={it.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: c.head, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.name}</p>
            <p style={{ margin: '1px 0 4px', fontSize: 11, color: c.body }}>
              Delivered {new Date(it.deliveredAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </p>
            <StarInput value={0} size={22} labels={false} onChange={(n) => setOpen({ item: it, rating: n })} />
          </div>
        </div>
      ))}

      {form.items.length > SHOW_FIRST && (
        <button type="button" onClick={() => setAll(!all)}
          style={{ marginTop: 6, background: 'none', border: 0, padding: 0, fontSize: 12, fontWeight: 600, color: c.primary, cursor: 'pointer' }}>
          {all ? 'Show fewer' : `Show ${form.items.length - SHOW_FIRST} more`}
        </button>
      )}

      {open && (
        <ReviewForm
          item={open.item}
          initialRating={open.rating}
          criteria={form.criteria}
          requireComment={form.requireComment}
          base={base}
          token={customerToken}
          c={c}
          fonts={ctx.fonts}
          onClose={() => setOpen(null)}
          onDone={() => {
            setForm((s) => ({ ...s, items: s.items.filter((x) => !(x.orderId === open.item.orderId && x.productId === open.item.productId)) }));
            setThanks(true);
            setOpen(null);
          }}
        />
      )}
    </div>
  );
};

const ReviewForm = ({ item, initialRating, criteria, requireComment, base, token, c, fonts, onClose, onDone }) => {
  const [rating, setRating] = useState(initialRating || 0);
  const [crit, setCrit] = useState({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);

  const submit = async () => {
    if (!rating) { setErr('Please choose a star rating.'); return; }
    if (requireComment && !comment.trim()) { setErr('Please write a short comment.'); return; }
    setBusy(true); setErr('');
    try {
      const r = await fetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          orderId: item.orderId,
          productId: item.productId,
          rating,
          comment: comment.trim(),
          criteria: criteria.filter((l) => crit[l]).map((l) => ({ label: l, rating: crit[l] })),
        }),
      });
      const j = await r.json();
      if (j && j.success) { onDone(); return; }
      if (r.status === 409) { onDone(); return; }
      setErr((j && j.error) || 'Could not save your review. Please try again.');
    } catch (e) {
      setErr('Could not reach the store. Please check your connection and try again.');
    }
    setBusy(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 300, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: c.bg, width: '100%', maxWidth: 480, maxHeight: '92vh', overflowY: 'auto', borderRadius: '16px 16px 0 0', padding: 16, fontFamily: fonts?.body || 'Inter' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: c.head }}>Add feedback</p>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 0, fontSize: 22, lineHeight: 1, cursor: 'pointer', color: c.body }}>×</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '12px 0' }}>
          <div style={{ width: 44, height: 44, borderRadius: 8, overflow: 'hidden', background: '#f2f4f7', flexShrink: 0 }}>
            {item.image && <img src={item.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
          </div>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: c.head }}>{item.name}</p>
        </div>

        <StarInput value={rating} onChange={setRating} size={34} />

        {criteria.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <p style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, color: c.body, textTransform: 'uppercase', letterSpacing: '.04em' }}>Tell us more about the product</p>
            {criteria.map((label) => (
              <div key={label} style={{ marginBottom: 10 }}>
                <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: c.head }}>{label}</p>
                <StarInput value={crit[label] || 0} onChange={(n) => setCrit((s) => ({ ...s, [label]: n }))} size={24} labels={false} />
              </div>
            ))}
          </div>
        )}

        <label style={{ display: 'block', marginTop: 16, fontSize: 13, fontWeight: 600, color: c.head }}>
          Your comment{requireComment ? '' : ' (optional)'}
          <textarea value={comment} onChange={(e) => setComment(e.target.value.slice(0, 1000))} rows={4}
            placeholder="What did you like or dislike? How was the quality, fit or delivery?"
            style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, padding: 10, border: `1px solid ${c.border}`, borderRadius: 8, fontSize: 14, fontFamily: 'inherit', resize: 'vertical', background: c.bg, color: c.head }} />
        </label>

        {err && <p role="alert" style={{ margin: '10px 0 0', fontSize: 12, color: '#b91c1c' }}>{err}</p>}

        <button type="button" onClick={submit} disabled={busy}
          style={{ marginTop: 14, width: '100%', padding: '12px 0', border: 0, borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: busy ? 'default' : 'pointer', background: c.button, color: c.buttonLabel, opacity: busy ? 0.7 : 1 }}>
          {busy ? 'Submitting…' : 'Submit review'}
        </button>
        <p style={{ margin: '8px 0 0', fontSize: 11, color: c.body, textAlign: 'center' }}>Your first name and last initial will be shown with your review.</p>
      </div>
    </div>
  );
};

export default RateYourPurchases;
