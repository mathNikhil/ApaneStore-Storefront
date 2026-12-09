import React from 'react';

const STAR = 'M12 2.5l2.95 6.2 6.8.9-5 4.7 1.25 6.7L12 17.7 6 21l1.25-6.7-5-4.7 6.8-.9L12 2.5z';

export const Star = ({ filled, size = 16, color = '#F5A623', empty = '#D5D9DD' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
    <path d={STAR} fill={filled ? color : empty} />
  </svg>
);

// Read-only row of stars, e.g. 4.3 -> four filled, one empty.
export const StarRow = ({ value = 0, size = 14 }) => (
  <span style={{ display: 'inline-flex', gap: 1 }} role="img" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} filled={n <= Math.round(value)} size={size} />)}
  </span>
);

const WORDS = ['', 'Very bad', 'Bad', 'Ok-ok', 'Good', 'Very good'];

// Tappable stars. onChange(n) with n = 1..5.
export const StarInput = ({ value = 0, onChange, size = 30, labels = true }) => (
  <div style={{ display: 'flex', gap: 6 }}>
    {[1, 2, 3, 4, 5].map((n) => (
      <button
        key={n}
        type="button"
        onClick={() => onChange(n)}
        aria-label={`${n} star${n > 1 ? 's' : ''}`}
        style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}
      >
        <Star filled={n <= value} size={size} />
        {labels && <span style={{ fontSize: 9, color: n === value ? '#191C1E' : '#8a949b', fontWeight: n === value ? 700 : 400 }}>{WORDS[n]}</span>}
      </button>
    ))}
  </div>
);
