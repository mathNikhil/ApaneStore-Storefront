import React, { useState } from 'react';
import AddressFields, { emptyAddress, validateAddress } from './AddressFields';

// Delivery address typed right inside the cart, so a first-time buyer never has to leave it.
// It is the SAME form as Profile > Add New Address (AddressFields), driven by the store owner's
// Step 5 address settings, and it saves to the same address book.
const DEFAULT_FIELDS = { recipientName: true, recipientMobile: true, addressLine1: true, addressLine2: false, city: true, state: true, pincode: true, landmark: false };

// oneOff = the counter (staff) types a customer's address for THIS order only: no name/mobile here (the
// Customer box has them), no label or default tick, and nothing is saved to the address book.
const CartAddressForm = ({ brand, address, profile, onSave, onCancel = null, oneOff = false, initial = null }) => {
  const baseFields = (address && address.fields) || DEFAULT_FIELDS;
  const fields = oneOff ? { ...baseFields, recipientName: false, recipientMobile: false } : baseFields;
  const brandColors = (brand && brand.colors) || {};
  const brandFonts = (brand && brand.fonts) || {};
  const [international, setInternational] = useState(false);
  const [form, setForm] = useState(() => {
    const digits = ((profile && profile.phone) || '').replace(/\D/g, '').slice(-10);
    if (initial) return { ...emptyAddress(), ...initial };
    return { ...emptyAddress(), isDefault: true, recipientName: (profile && profile.name) || '', recipientMobile: digits ? `+91 ${digits}` : '' };
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (k, v) => { setForm((p) => ({ ...p, [k]: v })); setErr(''); };

  const save = async () => {
    const msg = validateAddress(form, fields, international);
    if (msg) { setErr(msg); return; }
    setBusy(true);
    try {
      const r = await onSave({ ...form });
      if (r && r.success === false) setErr(r.error || 'Could not save the address. Try again.');
    } catch (x) { setErr('Could not save the address. Try again.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-3" data-testid="cart-address-form">
      <AddressFields form={form} onChange={change} fields={fields} showLabels={!oneOff && (!address || address.showAddressLabels !== false)}
        allowDefault={!oneOff && !!(address && address.allowDefaultAddress)} brandColors={brandColors} brandFonts={brandFonts}
        international={international} setInternational={setInternational} />
      {err && <p className="text-xs font-semibold" data-testid="addr-error" style={{ color: '#ba1a1a' }}>{err}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={busy} data-testid="addr-save" className="flex-1 py-2 rounded-lg text-sm font-bold text-white disabled:opacity-60"
          style={{ background: brandColors.button || brandColors.primary || '#006d2f' }}>{busy ? 'Saving…' : (oneOff ? 'Use this address' : 'Save Address')}</button>
        {onCancel && <button type="button" onClick={onCancel} className="flex-1 py-2 rounded-lg text-sm font-semibold border bg-transparent" style={{ borderColor: brandColors.secondary, color: brandColors.primary }}>Cancel</button>}
      </div>
    </div>
  );
};
export default CartAddressForm;
