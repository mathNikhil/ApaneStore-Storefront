import React from 'react';
import { INDIAN_STATES, CITIES_BY_STATE } from './addressData';

// ONE address form for the whole store. Profile "Add New Address" and the cart both render this,
// so what a customer is asked never differs between the two. Which fields show comes from the
// store owner's choice in the builder (Step 5 - Customer Address Configuration).
export const LABEL_OPTIONS = ['Home', 'Office', 'Other'];

export const emptyAddress = () => ({
  country: 'India', label: 'Home', recipientName: '', recipientMobile: '', recipientMobileCode: '+91',
  addressLine1: '', addressLine2: '', city: '', state: '', pincode: '', landmark: '', isDefault: false,
});

// Returns '' when fine, otherwise a plain sentence to show the customer.
export const validateAddress = (form, f, international) => {
  const missing = [];
  const blank = (v) => !String(v || '').trim();
  if (f.recipientName && blank(form.recipientName)) missing.push('Recipient Name');
  if (f.recipientMobile && blank(String(form.recipientMobile || '').replace(/^\+\d+\s?/, ''))) missing.push('Recipient Mobile');
  if (f.addressLine1 && blank(form.addressLine1)) missing.push('Address Line 1');
  if (international && blank(form.country)) missing.push('Country');
  if (f.state && blank(form.state)) missing.push('State');
  if (f.city && (blank(form.city) || form.city === '__other__')) missing.push('City');
  if (f.pincode && blank(form.pincode)) missing.push('Pincode');
  if (missing.length) return `Please fill in: ${missing.join(', ')}`;
  if (f.recipientMobile && !international && String(form.recipientMobile).replace(/^\+\d+\s?/, '').replace(/\D/g, '').length !== 10) return 'Mobile number needs 10 digits';
  if (f.pincode && !international && !/^\d{6}$/.test(String(form.pincode).trim())) return 'Pincode needs 6 digits';
  return '';
};

const AddressFields = ({ form, onChange, fields, showLabels = true, allowDefault = false, brandColors = {}, brandFonts = {}, international, setInternational }) => {
  const f = fields || {};
  const lab = { color: brandColors.fontBody, fontFamily: (brandFonts && brandFonts.body) || 'Inter' };
  const inp = 'w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black/10';
  const bd = { borderColor: brandColors.secondary };
  const star = <span className="text-red-500">*</span>;
  const cities = CITIES_BY_STATE[form.state] || [];
  const cityTyped = form.city === '__other__' || (form.city && !cities.includes(form.city));
  const text = (k, label, ph, req) => (
    <div>
      <label className="block text-xs font-medium mb-1" style={lab}>{label} {req && star}</label>
      <input type="text" value={form[k] || ''} onChange={(e) => onChange(k, e.target.value)} placeholder={ph} className={inp} style={bd} data-testid={`addr-${k}`} />
    </div>
  );
  return (
    <div className="space-y-3" data-testid="address-fields">
      {showLabels && (
        <div>
          <label className="block text-xs font-medium mb-1" style={lab}>Address Label</label>
          <select value={form.label} onChange={(e) => onChange('label', e.target.value)} className={inp} style={bd} data-testid="addr-label">
            {LABEL_OPTIONS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
      )}
      {f.recipientName && text('recipientName', 'Recipient Name', 'Enter recipient name', true)}
      {f.recipientMobile && (
        <div>
          <label className="block text-xs font-medium mb-1" style={lab}>Recipient Mobile {star}</label>
          <div className="flex gap-2">
            <select value={form.recipientMobileCode || '+91'} onChange={(e) => onChange('recipientMobileCode', e.target.value)}
              className="px-2 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black/10" style={{ ...bd, width: '80px', flexShrink: 0 }}>
              <option value="+91">🇮🇳 +91</option><option value="+1">🇺🇸 +1</option><option value="+44">🇬🇧 +44</option>
              <option value="+971">🇦🇪 +971</option><option value="+65">🇸🇬 +65</option><option value="+60">🇲🇾 +60</option><option value="+61">🇦🇺 +61</option>
            </select>
            <input type="tel" inputMode="numeric" value={String(form.recipientMobile || '').replace(/^\+\d+\s?/, '')}
              onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 10); const c = form.recipientMobileCode || '+91'; onChange('recipientMobile', `${c} ${d}`); }}
              placeholder="10-digit mobile" maxLength={10} className={`flex-1 ${inp}`} style={bd} data-testid="addr-recipientMobile" />
          </div>
        </div>
      )}
      {f.addressLine1 && text('addressLine1', 'Address Line 1', 'Enter address line 1', true)}
      {f.addressLine2 && text('addressLine2', 'Address Line 2', 'Enter address line 2 (optional)', false)}

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-medium" style={lab}>Country</label>
          <div className="flex gap-1">
            <button type="button" onClick={() => { setInternational(false); onChange('country', 'India'); }} className="text-xs font-medium px-2 py-1 rounded-full transition-all"
              style={{ background: !international ? brandColors.primary : '#f0f0f0', color: !international ? '#fff' : '#556067' }}>🇮🇳 India</button>
            <button type="button" onClick={() => { setInternational(true); onChange('country', ''); }} className="text-xs font-medium px-2 py-1 rounded-full transition-all"
              style={{ background: international ? brandColors.primary : '#f0f0f0', color: international ? '#fff' : '#556067' }}>🌍 International</button>
          </div>
        </div>
        {international
          ? <input type="text" value={form.country || ''} onChange={(e) => onChange('country', e.target.value)} placeholder="Enter country" className={inp} style={bd} data-testid="addr-country" />
          : <input type="text" value="India" disabled className="w-full px-3 py-2 border rounded-lg text-sm bg-gray-50 text-gray-500" style={bd} />}
      </div>

      {f.state && (
        <div>
          <label className="block text-xs font-medium mb-1" style={lab}>State {star}</label>
          {international
            ? <input type="text" value={form.state} onChange={(e) => onChange('state', e.target.value)} placeholder="Enter state / province" className={inp} style={bd} data-testid="addr-state" />
            : (
              <select value={form.state} onChange={(e) => onChange('state', e.target.value)} className={`${inp} bg-white`} style={bd} data-testid="addr-state">
                <option value="">Select state</option>
                {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            )}
        </div>
      )}

      {f.city && (
        <div>
          <label className="block text-xs font-medium mb-1" style={lab}>City {star}</label>
          {international
            ? <input type="text" value={form.city} onChange={(e) => onChange('city', e.target.value)} placeholder="Enter city" className={inp} style={bd} data-testid="addr-city" />
            : (
              <>
                <select value={cityTyped ? '__other__' : form.city} onChange={(e) => onChange('city', e.target.value)} className={`${inp} bg-white`} style={bd} data-testid="addr-city">
                  <option value="">Select city</option>
                  {cities.map((c) => <option key={c} value={c}>{c}</option>)}
                  <option value="__other__">Other</option>
                </select>
                {cityTyped && (
                  <input type="text" value={form.city === '__other__' ? '' : form.city} onChange={(e) => onChange('city', e.target.value || '__other__')}
                    placeholder="Enter city name" className={`${inp} mt-2`} style={bd} data-testid="addr-city-other" />
                )}
              </>
            )}
        </div>
      )}

      {f.pincode && (
        <div>
          <label className="block text-xs font-medium mb-1" style={lab}>Pincode {star}</label>
          <input type="text" inputMode={international ? undefined : 'numeric'} maxLength={international ? 12 : 6} value={form.pincode}
            onChange={(e) => onChange('pincode', international ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Enter pincode" className={inp} style={bd} data-testid="addr-pincode" />
        </div>
      )}
      {f.landmark && text('landmark', 'Landmark', 'Enter landmark (optional)', false)}

      {allowDefault && (
        <label className="flex items-center gap-2 text-sm" style={lab}>
          <input type="checkbox" checked={!!form.isDefault} onChange={(e) => onChange('isDefault', e.target.checked)} data-testid="addr-default" />
          Set as default address
        </label>
      )}
    </div>
  );
};
export default AddressFields;
