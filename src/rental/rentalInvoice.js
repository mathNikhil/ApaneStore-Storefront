// Printable rental invoice for the customer. Built from the booking row the customer already has,
// so it needs no extra request. Shows the booking's current status at the moment of printing.
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = (n) => 'Rs.' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dt = (iso) => iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const KIND = { rent: 'Rent and GST', deposit: 'Security deposit', late_fee: 'Late fee', deduction: 'Damage charges', balance: 'Still to pay to the store', refund: 'Balance returned to you', advance: 'Advance' };

export function buildRentalInvoiceHtml(r, status, store = {}) {
  const brand = store.brand || {}, profile = store.profile || {}, cart = store.cart || {};
  const name = brand.name || brand.storeName || brand.brandName || 'Store';
  const bd = r.breakdown || {};
  const rent = Number(r.rental_amount || 0), gst = Number(bd.gstAmount || 0), gstPct = Number(bd.gstPercent || 0);
  const late = Number(r.late_fee_amount || 0), dmg = Number(r.damage_amount || 0);
  const deposit = Number(r.deposit_amount || 0);
  const payAtReturn = rent + gst + late + dmg;
  const label = status && status[0] ? status[0] : String(r.status || '');
  const timeline = [['Booked', r.created_at], ['Delivered', r.delivered_at], ['Returned', r.returned_at]].filter(x => x[1]);
  const ledger = Array.isArray(r.ledger) ? r.ledger : [];
  const line = (a, b, bold) => `<tr><td colspan="3" style="text-align:right;${bold ? 'font-weight:700;' : ''}border:none">${esc(a)}</td><td style="text-align:right;width:130px;${bold ? 'font-weight:700;' : ''}border:none">${esc(b)}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Rental invoice ${esc(r.booking_no)}</title>
<style>@page{size:A4;margin:14mm}body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:0;padding:24px;max-width:780px;margin:0 auto}
table{width:100%;border-collapse:collapse}th{text-align:left;padding:8px 10px;border-bottom:2px solid #0f172a;font-size:13px}td{padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:13px;vertical-align:top}
.st{display:inline-block;padding:3px 10px;border-radius:12px;background:#e0f2fe;color:#075985;font-weight:700;font-size:13px}
@media print{.np{display:none}}</style></head><body>
<div style="display:flex;justify-content:space-between;gap:20px">
 <div><div style="font-size:24px;font-weight:800">${esc(name)}</div>
  ${profile.storeAddress ? `<div style="font-size:13px;color:#475569;max-width:360px">${esc(profile.storeAddress)}</div>` : ''}
  ${profile.officeNumber ? `<div style="font-size:13px;color:#475569">Tel: ${esc(profile.officeNumber)}</div>` : ''}
  ${cart.gstNumber ? `<div style="font-size:13px;color:#475569">GSTIN: ${esc(cart.gstNumber)}</div>` : ''}</div>
 <div style="text-align:right"><div style="font-size:20px;font-weight:800;letter-spacing:1px">RENTAL INVOICE</div>
  <div style="font-size:13px;margin-top:4px">Booking # <b>${esc(r.booking_no)}</b></div>
  <div style="font-size:13px">Date: ${esc(dt(r.created_at || r.requested_start))}</div>
  <div style="margin-top:6px"><span class="st" data-testid="inv-status">Status: ${esc(label)}</span></div>
  <div style="font-size:11px;color:#64748b;margin-top:3px">As on ${esc(dt(new Date().toISOString()))}</div></div></div>
${r.is_overdue ? `<div style="margin-top:12px;padding:8px 12px;background:#fef2f2;color:#b91c1c;border-radius:8px;font-size:13px;font-weight:700">Overdue. A late fee applies until the item is handed back.</div>` : ''}
<div style="margin-top:16px;padding:12px;background:#f8fafc;border-radius:8px;font-size:13px"><b>Billed to</b><br>${esc(r.customer_name || 'Customer')}${r.customer_phone ? '<br>Mobile: ' + esc(r.customer_phone) : ''}</div>
<table style="margin-top:16px"><thead><tr><th>Item</th><th>Rental period</th><th style="text-align:right">Qty</th><th style="text-align:right">Rent</th></tr></thead>
<tbody><tr><td><b>${esc(r.product_name)}</b>${bd.text ? `<div style="color:#64748b;font-size:12px">${esc(bd.text)}</div>` : ''}</td>
<td>${esc(dt(r.requested_start))}<br>to ${esc(dt(r.requested_end))}</td><td style="text-align:right">${esc(r.quantity)}</td><td style="text-align:right">${esc(rs(rent))}</td></tr>
${gst > 0 ? line(`GST${gstPct ? ' ' + gstPct + '%' : ''} on rent`, rs(gst)) : ''}${late > 0 ? line('Late fee', rs(late)) : ''}${dmg > 0 ? line('Damage charges', rs(dmg)) : ''}
${line('Pay at return', rs(payAtReturn), true)}${deposit > 0 ? line('Security deposit (refundable)', rs(deposit)) : ''}</tbody></table>
${ledger.length ? `<div style="font-weight:700;margin-top:18px;font-size:13px">Money summary</div><table><tbody>${ledger.map(l => `<tr><td>${esc(KIND[l.kind] || l.kind)}</td><td style="text-transform:capitalize">${esc(l.status)}</td><td style="text-align:right">${esc(rs(l.amount))}</td></tr>`).join('')}</tbody></table>` : ''}
${timeline.length ? `<div style="font-weight:700;margin-top:18px;font-size:13px">Progress</div><div style="font-size:13px">${timeline.map(t => `${esc(t[0])}: ${esc(dt(t[1]))}`).join('<br>')}</div>` : ''}
<div style="margin-top:22px;font-size:12px;color:#475569">The security deposit is returned once the item is back in good condition. Rent, GST and any late fee or damage charge are settled from it at return.</div>
<div style="text-align:center;margin-top:22px" class="np"><button onclick="window.print()" style="padding:9px 26px;background:#006d2f;color:#fff;border:none;border-radius:8px;font-weight:600;cursor:pointer">Print</button></div>
</body></html>`;
}

export function printRentalInvoice(r, status, store) {
  const w = window.open('', '_blank', 'width=900,height=800');
  if (!w) return false;
  w.document.write(buildRentalInvoiceHtml(r, status, store));
  w.document.close();
  setTimeout(() => { try { w.print(); } catch (_) { /* user can press Print */ } }, 500);
  return true;
}
