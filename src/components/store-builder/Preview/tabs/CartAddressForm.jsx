import React, { useState } from 'react';

// Delivery address typed right inside the cart, so a first-time buyer never has to leave it.
// Uses the same fields the store owner chose in the builder (address.fields) and saves to the
// same address book as the Profile tab.
const DEFAULT_FIELDS = { recipientName: true, recipientMobile: true, addressLine1: true, addressLine2: false, city: true, state: true, pincode: true, landmark: false };

const CartAddressForm = ({ brand, fields, profile, onSave, onCancel = null }) => {
  const f = fields || DEFAULT_FIELDS;
  const [form, setForm] = useState({
    label: 'Home', recipientName: (profile && profile.name) || '', recipientMobile: ((profile && profile.phone) || '').replace(/\D/g, '').slice(-10),
    addressLine1: '', addressLine2: '', city: '', state: '', pincode: '', landmark: '', isDefault: true,
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setForm((p) => ({ ...p, [k]: e.target.value })); setErr(''); };
  const primary = (brand && brand.colors && brand.colors.primary) || '#006d2f';

  const rows = [
    ['recipientName', 'Name', 'text'], ['recipientMobile', 'Mobile number', 'tel'], ['addressLine1', 'Address', 'text'],
    ['addressLine2', 'Area / street (optional)', 'text'], ['city', 'City', 'text'], ['state', 'State', 'text'], ['pincode', 'Pincode', 'text'], ['landmark', 'Landmark (optional)', 'text'],
  ].filter(([k]) => f[k]);

  const save = async () => {
    const missing = rows.filter(([k, l]) => !/optional/.test(l) && !String(form[k] || '').trim()).map(([, l]) => l);
    if (missing.length) { setErr(`Please fill in: ${missing.join(', ')}`); return; }
    if (f.recipientMobile && form.recipientMobile.replace(/\D/g, '').length < 10) { setErr('Mobile number needs 10 digits'); return; }
    if (f.pincode && !/^\d{6}$/.test(form.pincode.trim())) { setErr('Pincode needs 6 digits'); return; }
    setBusy(true);
    try {
      const r = await onSave({ ...form, recipientMobile: form.recipientMobile.replace(/\D/g, '').slice(-10) });
      if (r && r.success === false) setErr(r.error || 'Could not save the address. Try again.');
    } catch (x) { setErr('Could not save the address. Try again.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-2" data-testid="cart-address-form">
      {rows.map(([k, label, type]) => (
        <input key={k} type={type} value={form[k]} onChange={set(k)} placeholder={label} aria-label={label} data-testid={`addr-${k}`}
          inputMode={k === 'recipientMobile' || k === 'pincode' ? 'numeric' : undefined} maxLength={k === 'pincode' ? 6 : k === 'recipientMobile' ? 10 : 120}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none" />
      ))}
      {err && <p className="text-xs font-semibold" data-testid="addr-error" style={{ color: '#ba1a1a' }}>{err}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={busy} data-testid="addr-save" className="flex-1 py-2 rounded-lg text-sm font-bold text-white disabled:opacity-60" style={{ background: primary }}>{busy ? 'Saving…' : 'Save address'}</button>
        {onCancel && <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg text-sm font-semibold border bg-transparent">Cancel</button>}
      </div>
    </div>
  );
};
export default CartAddressForm;
