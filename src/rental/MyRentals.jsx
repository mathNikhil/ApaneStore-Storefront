// "My rentals" list, shown in the Orders tab of a rental store.
import React, { useEffect, useState } from 'react';
import { rentalApi } from './rentalApi';

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const when = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const LABEL = {
  pending: ['Waiting for store', '#b45309', '#fef3c7'], confirmed: ['Confirmed', '#047857', '#d1fae5'],
  declined: ['Declined', '#b91c1c', '#fee2e2'], cancelled: ['Withdrawn', '#4b5563', '#e5e7eb'], expired: ['Expired', '#4b5563', '#e5e7eb'],
  dispatched: ['On the way to you', '#1d4ed8', '#dbeafe'], delivered: ['Delivered', '#1d4ed8', '#dbeafe'], accepted: ['With you', '#1d4ed8', '#dbeafe'],
  return_requested: ['Return requested', '#b45309', '#fef3c7'], return_in_transit: ['Return on the way', '#b45309', '#fef3c7'],
  returned: ['Returned', '#047857', '#d1fae5'], inspection: ['Being checked', '#6d28d9', '#ede9fe'],
  refund_initiated: ['Refund on the way', '#047857', '#d1fae5'], refund_paid: ['Refund paid', '#047857', '#d1fae5'], closed: ['Closed', '#4b5563', '#e5e7eb'],
};
const MODES = [['pickup', 'Store collects it from me'], ['courier', 'I send it by courier'], ['dropoff', 'I drop it at the store']];

export default function MyRentals({ ctx }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [returning, setReturning] = useState(null);
  const [tracking, setTracking] = useState('');
  const load = async () => {
    try { setRows(await rentalApi.mine(ctx.storeId, ctx.customerToken)); setErr(''); }
    catch (e) { setErr(e.message); setRows([]); }
  };
  useEffect(() => { if (ctx.customerToken) load(); }, [ctx.customerToken]);
  if (!ctx.customerToken || rows === null) return null;
  if (!rows.length && !err) return null;

  const withdraw = async (id) => { try { await rentalApi.withdraw(ctx.storeId, ctx.customerToken, id); load(); } catch (e) { setErr(e.message); } };

  const run = async (fn) => { try { setErr(''); await fn(); setReturning(null); setTracking(''); load(); } catch (e) { setErr(e.message); } };

  return (
    <div className="mb-6">
      <h3 className="font-semibold text-base mb-2">My rentals</h3>
      {err && <p className="text-sm text-red-600 mb-2">{err}</p>}
      {rows.map(r => {
        const [label, fg, bg] = LABEL[r.status] || [r.status, '#374151', '#e5e7eb'];
        return (
          <div key={r.id} className="rounded-xl border border-gray-200 p-3 mb-2 bg-white">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium text-sm">{r.product_name}{r.quantity > 1 ? ` × ${r.quantity}` : ''}</p>
                <p className="text-xs text-gray-500">{r.booking_no}</p>
              </div>
              <span className="text-xs font-semibold px-2 py-1 rounded-full" style={{ color: fg, background: bg }}>{label}</span>
            </div>
            <p className="text-xs text-gray-600 mt-2">{when(r.requested_start)} to {when(r.requested_end)}</p>
            <p className="text-xs text-gray-600">{r.breakdown && r.breakdown.text} · Rental {money(r.rental_amount)}{Number(r.deposit_amount) > 0 ? ` · Deposit ${money(r.deposit_amount)}` : ''}</p>
            {r.status === 'declined' && r.decline_reason && <p className="text-xs text-red-600 mt-1">Reason: {r.decline_reason}</p>}
            {r.is_overdue && <p className="text-xs font-semibold text-red-600 mt-1">Overdue. A late fee of {money(r.late_fee_per_day * r.quantity)} per day applies until you hand it back.</p>}
            {r.status === 'dispatched' && <p className="text-xs text-gray-600 mt-1">Dispatched. You can confirm once it reaches you.</p>}
            {r.status === 'delivered' && <button onClick={() => run(() => rentalApi.accept(ctx.storeId, ctx.customerToken, r.id))} className="text-xs font-semibold mt-2 px-3 py-1.5 rounded-lg text-white" style={{ background: '#006d2f' }}>I received it</button>}
            {['delivered', 'accepted'].includes(r.status) && (returning === r.id ? (
              <div className="mt-2">
                {MODES.map(([k, l]) => <button key={k} onClick={() => run(() => rentalApi.requestReturn(ctx.storeId, ctx.customerToken, r.id, k))} className="block w-full text-left text-xs border border-gray-300 rounded-lg px-3 py-2 mb-1">{l}</button>)}
                <button onClick={() => setReturning(null)} className="text-xs text-gray-500 underline">Back</button>
              </div>
            ) : <button onClick={() => setReturning(r.id)} className="text-xs underline text-gray-700 mt-2 ml-1">Return it</button>)}
            {r.status === 'return_requested' && <p className="text-xs text-gray-600 mt-1">Return requested ({r.return_mode}). The store will confirm when it is back.</p>}
            {r.status === 'return_requested' && r.return_mode === 'courier' && (
              <div className="mt-2 flex gap-2">
                <input value={tracking} onChange={e => setTracking(e.target.value)} placeholder="Tracking number (optional)" className="flex-1 text-xs border border-gray-300 rounded-lg px-2 py-1.5" />
                <button onClick={() => run(() => rentalApi.handedToCourier(ctx.storeId, ctx.customerToken, r.id, tracking))} className="text-xs font-semibold px-3 rounded-lg text-white" style={{ background: '#006d2f' }}>Handed to courier</button>
              </div>)}
            {r.status === 'pending' && <button onClick={() => withdraw(r.id)} className="text-xs text-gray-500 underline mt-2">Withdraw request</button>}
          </div>
        );
      })}
    </div>
  );
}
