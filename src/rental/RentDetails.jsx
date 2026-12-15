// Rental side of a product's detail view: what it costs to rent, the deposit, and every option that can be rented.
// Also exports the Buy | Rent tab strip. Used by the live storefront and the builder preview.
import React from 'react';

const money = (v) => '₹' + Number(v).toLocaleString('en-IN');
const RATE_ROWS = [['hour', 'Per hour'], ['day', 'Per day'], ['week', 'Per week'], ['month', 'Per month']];

export function BuyRentTabs({ mode, onChange, color, fontColor }) {
  const tab = (key, label) => (
    <button type="button" data-testid={`tab-${key}`} onClick={() => onChange(key)}
      className="flex-1 py-1.5 text-sm font-semibold rounded-md transition-colors"
      style={mode === key ? { background: color, color: '#fff' } : { background: 'transparent', color: fontColor }}>
      {label}
    </button>
  );
  return (
    <div className="mt-3 flex gap-1 p-1 rounded-lg border" style={{ borderColor: `${color}55` }}>
      {tab('buy', 'Buy')}{tab('rent', 'Rent')}
    </div>
  );
}

export default function RentDetails({ product, color, fontColor, bodyColor, buttonColor, buttonLabelColor, onBook, previewNote, compact }) {
  const r = product.rental || {};
  const rates = r.rates || {};
  const rows = RATE_ROWS.filter(([k]) => Number(rates[k]) > 0);
  const variations = product.variations || [];
  return (
    <div data-testid="rent-details" className="mt-3">
      {rows.length === 0 && <p className="p-2 text-xs italic" style={{ color: bodyColor }}>No rental rate set yet.</p>}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="rate-tiles">
        {rows.map(([k]) => (
          <div key={k} className="rounded-lg border text-center py-2 px-1" style={{ borderColor: `${color}70` }}>
            <div className="text-lg font-bold leading-tight" style={{ color }}>{money(rates[k])}</div>
            <div className="text-xs mt-0.5" style={{ color: bodyColor }}>{({ hour: 'Hourly', day: 'Daily', week: 'Weekly', month: 'Monthly' })[k]}</div>
          </div>
        ))}
      </div>
      {r.depositMode === 'percent' && Number(r.depositPercent) > 0 && (
        <p className="mt-2 text-xs" style={{ color: bodyColor }}>
          Security deposit <b>{r.depositPercent}% of the item's value</b>, refunded after the item is returned and checked. The exact amount shows when you pick your dates.
        </p>
      )}
      {r.depositMode === 'multiplier' && Number(r.depositMultiplier) > 0 && (
        <p className="mt-2 text-xs" style={{ color: bodyColor }}>
          Security deposit <b>{r.depositMultiplier} days of rent</b>{Number(r.depositCap) > 0 ? `, up to ${money(r.depositCap)}` : ''}, refunded after the item is returned and checked.
        </p>
      )}
      {(!r.depositMode || r.depositMode === 'fixed') && Number(r.deposit) > 0 && (
        <p className="mt-2 text-xs" style={{ color: bodyColor }}>
          Security deposit <b>{money(r.deposit)}</b>, refunded after the item is returned and checked.
        </p>
      )}
      {Number(r.minHours) > 1 && <p className="mt-1 text-xs" style={{ color: bodyColor }}>Minimum rental {r.minHours} hours.</p>}
      <p className="mt-1 text-xs" style={{ color: bodyColor }}>You pay the cheapest mix of hours, days, weeks and months for the time you pick.</p>

      {!compact && variations.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium uppercase tracking-wider mb-1" style={{ color: bodyColor }}>Available to rent</p>
          <div className="space-y-1">
            {variations.map((v) => (
              <div key={v.id} className="flex items-center justify-between text-xs rounded-md px-2 py-1.5 border" style={{ borderColor: `${color}25`, color: fontColor }}>
                <span className="font-medium">{v.name}</span>
                <span style={{ color: bodyColor }}>
                  {(v.sizes || []).map(s => s.label || `${s.size || ''}${s.unit || ''}`).filter(Boolean).join(', ') || 'Standard'}
                </span>
              </div>
            ))}
          </div>
          {variations.length > 1 && <p className="mt-1 text-[11px]" style={{ color: bodyColor }}>Same rates for every option.</p>}
        </div>
      )}

      {compact ? null : onBook ? (
        <button type="button" data-testid="rent-book" onClick={onBook}
          className="w-full mt-4 py-2.5 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90"
          style={{ backgroundColor: buttonColor || color, color: buttonLabelColor || '#fff' }}>
          Choose dates and request
        </button>
      ) : (
        <p data-testid="rent-preview-note" className="mt-4 text-[11px] rounded-md p-2 border" style={{ color: bodyColor, borderColor: `${color}30` }}>
          {previewNote || 'Preview only. On your live store, customers pick start and end time here and send a booking request.'}
        </p>
      )}
    </div>
  );
}
