import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from '../../../services/api';

// Staff counter mode: /staff
// A staff member signs in with the company email + password the owner set,
// then types the customer's name and mobile to start an order for them.
// The server locks the order to the staff member's outlet; nothing here can change that.

const staffKey = (storeId) => `staff_counter_${storeId}`;
const sessionKey = (storeId) => `customer_session_${storeId}`;

export const readStaffMarker = (storeId) => {
  try { return JSON.parse(localStorage.getItem(staffKey(storeId)) || 'null'); } catch { return null; }
};

export const endStaffCustomer = (storeId) => {
  try {
    localStorage.removeItem(sessionKey(storeId));
    localStorage.removeItem(`customer_12hr_${storeId}`);
    const m = readStaffMarker(storeId);
    if (m) localStorage.setItem(staffKey(storeId), JSON.stringify({ ...m, customerName: null }));
  } catch { /* storage blocked */ }
};

const box = { maxWidth: 380, margin: '48px auto', padding: 24, background: '#fff', borderRadius: 14, boxShadow: '0 8px 30px rgba(0,0,0,.1)', fontFamily: 'Inter, sans-serif' };
const inp = { width: '100%', boxSizing: 'border-box', padding: 12, border: '1px solid #ddd', borderRadius: 8, fontSize: 15, marginBottom: 12 };
const btn = { width: '100%', padding: 14, border: 'none', borderRadius: 8, background: 'var(--store-primary, #006d2f)', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' };
const err = { background: '#ffebee', color: '#c62828', padding: 10, borderRadius: 8, marginBottom: 12, fontSize: 13 };

const StaffCounter = ({ storeId, subdomain, storeName }) => {
  const [marker, setMarker] = useState(() => readStaffMarker(storeId));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [enabled, setEnabled] = useState(null); // null = checking

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/store-admin/staff-login-options?subdomain=${encodeURIComponent(subdomain || '')}`)
      .then(r => r.json())
      .then(d => setEnabled(!!(d.data && d.data.companyLogin)))
      .catch(() => setEnabled(false));
  }, [subdomain]);

  const signIn = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await fetch(`${API_BASE_URL}/api/store-admin/staff-email-login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subdomain, email: email.trim(), password }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.success) { setError(d.error || 'Could not sign in'); return; }
      const canOrder = (d.data.permissions || []).some(p => p.page === 'orders' && p.access === 'edit');
      if (!canOrder) { setError('Your account cannot place orders. Ask your owner to give you Edit access on Orders.'); return; }
      const m = { staffToken: d.data.token, staffName: d.data.staffName, outletName: d.data.outletName || null, customerName: null };
      localStorage.setItem(staffKey(storeId), JSON.stringify(m));
      setMarker(m); setPassword('');
    } catch { setError('Network error. Try again.'); }
    finally { setBusy(false); }
  };

  const startOrder = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) { setError('Enter the customer name'); return; }
    if (!/^(\+?91)?[6-9]\d{9}$/.test(mobile.replace(/[\s-]/g, ''))) { setError('Enter a valid 10 digit mobile number'); return; }
    setBusy(true);
    try {
      const r = await fetch(`${API_BASE_URL}/api/store/${storeId}/staff-orders/customer-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${marker.staffToken}` },
        body: JSON.stringify({ name: name.trim(), mobile: mobile.replace(/[\s-]/g, '') }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { signOut(); setError('Your session ended. Sign in again.'); return; }
      if (!r.ok || !d.success) { setError(d.error || 'Could not start the order'); return; }
      const { token, customer } = d.data || d;
      localStorage.setItem(sessionKey(storeId), JSON.stringify({ customer, token, loginTime: Date.now() }));
      localStorage.setItem(staffKey(storeId), JSON.stringify({ ...marker, customerName: customer?.name || name.trim() }));
      window.location.href = '/' + window.location.search;
    } catch { setError('Network error. Try again.'); }
    finally { setBusy(false); }
  };

  const signOut = () => {
    try { localStorage.removeItem(staffKey(storeId)); endStaffCustomer(storeId); } catch { /* ignore */ }
    setMarker(null);
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6f8', padding: 16 }}>
      <div style={box}>
        <h2 style={{ margin: '0 0 4px' }}>{storeName || 'Store'} staff</h2>
        {enabled === null && !marker ? (
          <p style={{ color: '#667', fontSize: 13 }}>Loading...</p>
        ) : !enabled && !marker ? (
          <p style={{ color: '#667', fontSize: 14, lineHeight: 1.5 }}>
            Staff counter sign-in is not turned on for this store. Ask your store owner to turn on company email login under Staff in the admin panel.
          </p>
        ) : !marker ? (
          <form onSubmit={signIn}>
            <p style={{ color: '#667', fontSize: 13, margin: '0 0 16px' }}>Sign in with your company email.</p>
            {error && <div style={err}>{error}</div>}
            <input style={inp} type="email" placeholder="you@yourcompany.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" />
            <input style={inp} type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
            <button style={btn} disabled={busy || !email || !password}>{busy ? 'Signing in...' : 'Sign in'}</button>
          </form>
        ) : (
          <form onSubmit={startOrder}>
            <p style={{ color: '#667', fontSize: 13, margin: '0 0 16px' }}>
              {marker.staffName}{marker.outletName ? ` · ${marker.outletName}` : ''}
            </p>
            {error && <div style={err}>{error}</div>}
            <input style={inp} placeholder="Customer name" value={name} onChange={e => setName(e.target.value)} />
            <input style={inp} inputMode="numeric" placeholder="Customer mobile (10 digits)" value={mobile} onChange={e => setMobile(e.target.value)} />
            <button style={btn} disabled={busy}>{busy ? 'Starting...' : 'Start order'}</button>
            <button type="button" onClick={signOut} style={{ ...btn, background: '#eee', color: '#333', marginTop: 10 }}>Sign out</button>
          </form>
        )}
      </div>
    </div>
  );
};

export default StaffCounter;
