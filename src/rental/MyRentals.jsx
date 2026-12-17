// Rent bookings in the Orders page (Rent tab). Same card layout as the Buy orders.
import React, { useEffect, useState } from 'react';
import { rentalApi } from './rentalApi';
import { printRentalInvoice } from './rentalInvoice';

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const when = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const LABEL = {
  pending: ['Waiting for store', '#b45309', '#fef3c7'], confirmed: ['Confirmed', '#047857', '#d1fae5'],
  declined: ['Declined', '#b91c1c', '#fee2e2'], cancelled: ['Withdrawn', '#4b5563', '#e5e7eb'], expired: ['Expired', '#4b5563', '#e5e7eb'],
  dispatched: ['On the way to you', '#1d4ed8', '#dbeafe'], delivered: ['Delivered', '#1d4ed8', '#dbeafe'], accepted: ['With you', '#1d4ed8', '#dbeafe'],
  return_requested: ['Return requested', '#b45309', '#fef3c7'], return_in_transit: ['Return on the way', '#b45309', '#fef3c7'],
  returned: ['Returned', '#047857', '#d1fae5'], inspection: ['Being checked', '#6d28d9', '#ede9fe'],
  refund_initiated: ['Refund initiated', '#b45309', '#fef3c7'], refund_paid: ['Balance transferred', '#047857', '#d1fae5'], closed: ['Closed', '#4b5563', '#e5e7eb'],
};
const ALL_MODES = { pickup: ['pickup', 'Store collects it from me'], courier: ['courier', 'I send it by courier'], dropoff: ['dropoff', 'I drop it at the store'] };
// Return options follow the store's handover setting: store pickup -> drop at store, we deliver and collect -> store collects, customer pays courier -> courier.
const modesFor = (settings) => {
  const m = (settings && settings.handoverMode) || 'walkin';
  return [ALL_MODES[m === 'company_delivery' ? 'pickup' : m === 'customer_delivery' ? 'courier' : 'dropoff']];
};

const FILTERS = [['all', 'All Bookings'], ['pending', 'Pending'], ['active', 'Active'], ['done', 'Completed']];
const GROUP = {
  pending: ['pending'],
  active: ['confirmed', 'dispatched', 'delivered', 'accepted', 'return_requested', 'return_in_transit'],
  done: ['returned', 'inspection', 'refund_initiated', 'refund_paid', 'closed', 'declined', 'cancelled', 'expired'],
};
const imageOf = (products, id) => {
  const cats = (products && products.categories) || [];
  for (const c of cats) for (const p of (c.products || [])) if (String(p.id) === String(id)) {
    const im = (p.images || [])[0]; return typeof im === 'string' ? im : im && (im.url || im.preview || im.src) || '';
  }
  return '';
};


const sumKind = (ledger, kind, only) => (ledger || []).filter(l => l.kind === kind && (!only || l.status === only)).reduce((a, l) => a + Number(l.amount), 0);
const mask = { padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 14, width: '100%', boxSizing: 'border-box' };

// Refund stage: full breakup of the deposit, and where the customer wants the balance sent.
function RefundBox({ r, ctx, primary, body, head, onSaved }) {
  const ledger = r.ledger || [];
  const deposit = sumKind(ledger, 'deposit', 'received');
  const rent = sumKind(ledger, 'rent'), late = sumKind(ledger, 'late_fee'), dmg = sumKind(ledger, 'deduction');
  const refund = sumKind(ledger, 'refund'), owed = sumKind(ledger, 'balance');
  const initiated = r.status === 'refund_initiated';
  const saved = r.refund_details;
  const [edit, setEdit] = useState(false);
  const [m, setM] = useState('upi');
  const [f, setF] = useState({ upiId: '', accountHolder: '', bankName: '', accountNumber: '', ifsc: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setErr('');
    try { await rentalApi.refundDetails(ctx.storeId, ctx.customerToken, r.id, { method: m, ...f }); setEdit(false); onSaved(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const row = (l, v, strong) => <div className={'flex justify-between text-xs' + (strong ? ' font-bold' : '')} style={{ color: strong ? head : body }}><span>{l}</span><span>{v}</span></div>;
  return (
    <div className="mt-3 pt-3 border-t border-[#f2f4f7] space-y-1" data-testid="refund-box">
      <p className="text-sm font-bold" style={{ color: head }}>{initiated ? 'Your deposit balance' : 'Balance transferred'}</p>
      {row('Security deposit paid', money(deposit))}
      {rent > 0 && row('Rent + GST', '− ' + money(rent))}
      {late > 0 && row('Late fee', '− ' + money(late))}
      {dmg > 0 && row('Damage charges', '− ' + money(dmg))}
      {refund > 0 && row(initiated ? 'Balance to be transferred to you' : 'Balance transferred to you', money(refund), true)}
      {owed > 0 && row('Still to pay to the store', money(owed), true)}
      {refund > 0 && initiated && (
        <div className="pt-2">
          {saved && !edit ? (
            <div className="text-xs rounded-lg bg-gray-50 border border-gray-200 p-2" style={{ color: body }} data-testid="refund-saved">
              <p className="font-semibold" style={{ color: head }}>Transfer details shared</p>
              {saved.method === 'upi' ? <p>UPI: {saved.upi}</p> : <p>{saved.holder}, {saved.bankName}, a/c {saved.account}, IFSC {saved.ifsc}</p>}
              <button type="button" className="underline mt-1" onClick={() => setEdit(true)}>Change details</button>
            </div>
          ) : (
            <div className="space-y-2" data-testid="refund-form">
              <p className="text-xs font-semibold" style={{ color: head }}>Where should we send your {money(refund)}?</p>
              <div className="flex gap-2">
                {[['upi', 'UPI'], ['bank', 'Bank account']].map(([k, l]) => <button key={k} type="button" onClick={() => setM(k)} className="px-3 py-1 text-xs font-semibold rounded-full border-2 bg-transparent" style={m === k ? { borderColor: primary, color: primary } : { borderColor: '#d1d5db', color: body }}>{l}</button>)}
              </div>
              {m === 'upi'
                ? <input style={mask} placeholder="UPI ID, like name@bank" value={f.upiId} onChange={set('upiId')} data-testid="rf-upi" autoComplete="off" />
                : (<>
                  <input style={mask} placeholder="Account holder name" value={f.accountHolder} onChange={set('accountHolder')} data-testid="rf-holder" autoComplete="off" />
                  <input style={mask} placeholder="Bank name" value={f.bankName} onChange={set('bankName')} data-testid="rf-bank" autoComplete="off" />
                  <input style={mask} placeholder="Account number" inputMode="numeric" value={f.accountNumber} onChange={set('accountNumber')} data-testid="rf-acc" autoComplete="off" />
                  <input style={mask} placeholder="IFSC code" value={f.ifsc} onChange={(e) => setF({ ...f, ifsc: e.target.value.toUpperCase() })} data-testid="rf-ifsc" autoComplete="off" />
                </>)}
              {err && <p className="text-xs text-red-600">{err}</p>}
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={save} className="px-3 py-1.5 text-xs font-semibold rounded-lg text-white" style={{ background: primary }} data-testid="rf-save">Share details</button>
                {saved && <button type="button" className="text-xs underline" style={{ color: body }} onClick={() => setEdit(false)}>Cancel</button>}
              </div>
            </div>)}
        </div>)}
      {!initiated && saved && refund > 0 && <p className="text-xs pt-1" style={{ color: body }}>Sent to {saved.method === 'upi' ? 'UPI ' + saved.upi : saved.holder + ', ' + saved.bankName + ' a/c ' + saved.account}</p>}
    </div>
  );
}

export default function MyRentals({ ctx, colors = {}, products = null, store = null }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [returning, setReturning] = useState(null);
  const [tracking, setTracking] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null);
  const primary = colors.primary || '#006d2f', head = colors.fontHeader || '#191C1E', body = colors.fontBody || '#556067', bg = colors.background || '#FFFFFF', second = colors.secondary || '#d1d5db';
  const load = async () => {
    try { setRows(await rentalApi.mine(ctx.storeId, ctx.customerToken)); setErr(''); }
    catch (e) { setErr(e.message); setRows([]); }
  };
  useEffect(() => { if (ctx.customerToken) load(); else setRows([]); }, [ctx.customerToken]);
  const withdraw = async (id) => { try { await rentalApi.withdraw(ctx.storeId, ctx.customerToken, id); load(); } catch (e) { setErr(e.message); } };
  const run = async (fn) => { try { setErr(''); await fn(); setReturning(null); setTracking(''); load(); } catch (e) { setErr(e.message); } };

  const list = (rows || []).filter(r => filter === 'all' || GROUP[filter].includes(r.status));
  const pill = (on) => ({ borderColor: on ? primary : second, color: on ? primary : body });

  return (
    <div className="p-4 max-w-3xl mx-auto pb-24" data-testid="my-rentals">
      <h2 className="text-xl font-bold mb-2" style={{ color: head }}>My Rentals</h2>
      <p className="text-sm mb-4" style={{ color: body }}>Track your rental bookings and returns.</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {FILTERS.map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className="px-3 py-1.5 rounded-full text-sm font-medium transition-colors border-2 bg-transparent" style={pill(filter === k)}>{l}</button>))}
      </div>
      {err && <p className="text-sm text-red-600 mb-2">{err}</p>}
      {!ctx.customerToken ? (
        <div className="text-center py-12" style={{ color: body }}><p>Log in to see your rentals.</p></div>
      ) : rows === null ? (
        <div className="text-center py-12" style={{ color: body }}><p>Loading…</p></div>
      ) : list.length === 0 ? (
        <div className="text-center py-12" style={{ color: body }}>
          <span className="material-symbols-outlined text-6xl block mb-4 opacity-30">receipt_long</span>
          <p>{filter !== 'all' ? FILTERS.find(f => f[0] === filter)[1].toLowerCase() + ' ' : ''}rentals found</p>
        </div>
      ) : (
        <div className="space-y-4">
          {list.map(r => {
            const [label, fg, bgc] = LABEL[r.status] || [r.status, '#374151', '#e5e7eb'];
            const gst = Number((r.breakdown && r.breakdown.gstAmount) || 0);
            const rent = Number(r.rental_amount || 0);
            const img = imageOf(products, r.product_id);
            return (
              <div key={r.id} className="rounded-lg border p-4" style={{ backgroundColor: bg }} data-testid="rental-card">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="text-xs" style={{ color: body }}>BOOKING ID</p>
                    <p className="font-mono text-sm font-semibold" style={{ color: head }}>{r.booking_no}</p>
                  </div>
                  <span className="px-2 py-1 rounded-full text-xs font-medium" style={{ color: fg, background: bgc }}>{label}</span>
                </div>
                <div className="py-2 border-t border-[#f2f4f7]">
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-lg bg-[#f2f4f7] flex items-center justify-center overflow-hidden flex-shrink-0">
                      {img ? <img src={img} alt={r.product_name} className="w-full h-full object-cover" /> : <span className="material-symbols-outlined text-[#bbcbb9] text-2xl">image</span>}
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-sm" style={{ color: head }}>{r.product_name}</p>
                      <p className="text-xs" style={{ color: body }}>{when(r.requested_start)} to {when(r.requested_end)} • {r.quantity} {r.quantity === 1 ? 'unit' : 'units'}</p>
                    </div>
                    <p className="font-bold text-sm" style={{ color: primary }}>{money(rent)}</p>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-[#f2f4f7] space-y-1">
                  <div className="flex justify-between text-xs" style={{ color: body }}><span>Rent</span><span>{money(rent)}</span></div>
                  {gst > 0 && <div className="flex justify-between text-xs" style={{ color: body }}><span>GST</span><span>{money(gst)}</span></div>}
                  {Number(r.deposit_amount) > 0 && <div className="flex justify-between text-xs" style={{ color: body }}><span>Security deposit (refundable)</span><span>{money(r.deposit_amount)}</span></div>}
                  <div className="flex justify-between text-sm font-bold pt-1 border-t border-[#f2f4f7]">
                    <span style={{ color: body }}>Pay at return</span><span style={{ color: primary }}>{money(rent + gst)}</span>
                  </div>
                </div>
                {['refund_initiated', 'refund_paid'].includes(r.status) && r.ledger && <RefundBox r={r} ctx={ctx} primary={primary} body={body} head={head} onSaved={load} />}
                {r.status === 'declined' && r.decline_reason && <p className="text-xs text-red-600 mt-2">Reason: {r.decline_reason}</p>}
                {r.is_overdue && <p className="text-xs font-semibold text-red-600 mt-2">Overdue. A late fee of {money(r.late_fee_per_day * r.quantity)} per day applies until you hand it back.</p>}
                {r.status === 'dispatched' && <p className="text-xs mt-2" style={{ color: body }}>Dispatched. You can confirm once it reaches you.</p>}
                {r.status === 'return_requested' && <p className="text-xs mt-2" style={{ color: body }}>Return requested ({r.return_mode}). The store will confirm when it is back.</p>}
                {r.status === 'return_requested' && r.return_mode === 'courier' && (
                  <div className="mt-2 flex gap-2">
                    <input value={tracking} onChange={e => setTracking(e.target.value)} placeholder="Tracking number (optional)" className="flex-1 text-xs border border-gray-300 rounded-lg px-2 py-1.5" />
                    <button onClick={() => run(() => rentalApi.handedToCourier(ctx.storeId, ctx.customerToken, r.id, tracking))} className="text-xs font-semibold px-3 rounded-lg text-white" style={{ background: primary }}>Handed to courier</button>
                  </div>)}
                {returning === r.id && (
                  <div className="mt-2">
                    {modesFor(ctx.settings).map(([k, l]) => <button key={k} onClick={() => run(() => rentalApi.requestReturn(ctx.storeId, ctx.customerToken, r.id, k))} className="block w-full text-left text-xs border border-gray-300 rounded-lg px-3 py-2 mb-1">{l}</button>)}
                    <button onClick={() => setReturning(null)} className="text-xs underline" style={{ color: body }}>Back</button>
                  </div>)}
                {open === r.id && (
                  <div className="mt-3 pt-3 border-t border-[#f2f4f7] text-xs space-y-1" style={{ color: body }}>
                    {r.breakdown && r.breakdown.text && <p>{r.breakdown.text}</p>}
                    {Number(r.late_fee_per_day) > 0 && <p>Late fee {money(r.late_fee_per_day)} per day{Number(r.grace_hours) > 0 ? ` after ${r.grace_hours} hours` : ''}.</p>}
                    {r.customer_note && <p>Your note: {r.customer_note}</p>}
                  </div>)}
                <div className="flex flex-wrap justify-between items-center mt-3 pt-3 border-t border-[#f2f4f7]">
                  <p className="text-xs" style={{ color: body }}>{r.created_at ? when(r.created_at) : ''}</p>
                  <div className="flex flex-wrap gap-2">
                    {r.status === 'delivered' && <button onClick={() => run(() => rentalApi.accept(ctx.storeId, ctx.customerToken, r.id))} className="px-3 py-1 text-xs font-semibold rounded-lg text-white" style={{ background: primary }}>I received it</button>}
                    {['delivered', 'accepted'].includes(r.status) && returning !== r.id && <button onClick={() => setReturning(r.id)} className="px-3 py-1 text-xs font-semibold rounded-lg border-2 bg-transparent" style={{ borderColor: primary, color: primary }}>Return it</button>}
                    {r.status === 'pending' && <button onClick={() => withdraw(r.id)} className="px-3 py-1 text-xs font-semibold rounded-lg border-2 bg-transparent" style={{ borderColor: second, color: body }}>Withdraw request</button>}
                    {!['pending', 'declined', 'cancelled', 'expired'].includes(r.status) && <button onClick={() => printRentalInvoice(r, LABEL[r.status], store || {})} className="px-3 py-1 text-xs font-semibold rounded-lg border-2 bg-transparent" style={{ borderColor: second, color: body }} data-testid="rental-print">Print invoice</button>}
                    <button onClick={() => setOpen(open === r.id ? null : r.id)} className="px-3 py-1 text-xs font-semibold rounded-lg border-2 bg-transparent" style={{ borderColor: second, color: body }}>{open === r.id ? 'Hide Details' : 'View Details'}</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
