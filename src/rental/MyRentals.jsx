// "My rentals" list, shown in the Orders tab of a rental store.
import React, { useEffect, useState } from 'react';
import { rentalApi } from './rentalApi';

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const when = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const LABEL = {
  pending: ['Waiting for store', '#b45309', '#fef3c7'], confirmed: ['Confirmed', '#047857', '#d1fae5'],
  declined: ['Declined', '#b91c1c', '#fee2e2'], cancelled: ['Withdrawn', '#4b5563', '#e5e7eb'], expired: ['Expired', '#4b5563', '#e5e7eb'],
};

export default function MyRentals({ ctx }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const load = async () => {
    try { setRows(await rentalApi.mine(ctx.storeId, ctx.customerToken)); setErr(''); }
    catch (e) { setErr(e.message); setRows([]); }
  };
  useEffect(() => { if (ctx.customerToken) load(); }, [ctx.customerToken]);
  if (!ctx.customerToken || rows === null) return null;
  if (!rows.length && !err) return null;

  const withdraw = async (id) => { try { await rentalApi.withdraw(ctx.storeId, ctx.customerToken, id); load(); } catch (e) { setErr(e.message); } };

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
            {r.status === 'pending' && <button onClick={() => withdraw(r.id)} className="text-xs text-gray-500 underline mt-2">Withdraw request</button>}
          </div>
        );
      })}
    </div>
  );
}
