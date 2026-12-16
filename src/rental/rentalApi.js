import { API_BASE_URL } from '../services/api';

async function call(storeId, path, token, method = 'GET', body) {
  const res = await fetch(`${API_BASE_URL}/api/store/${storeId}/rentals${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch (_) { /* not json */ }
  if (!res.ok || !json || json.success === false) {
    const e = new Error((json && json.error) || 'Something went wrong. Please try again.');
    e.code = json && json.code; e.status = res.status;
    throw e;
  }
  return json.data;
}

export const rentalApi = {
  availability: (storeId) => call(storeId, '/availability', null),
  slots: (storeId, p) => call(storeId, `/slots?${new URLSearchParams(p).toString()}`, null),
  quote: (storeId, token, p) => call(storeId, '/quote', token, 'POST', p),
  create: (storeId, token, p) => call(storeId, '', token, 'POST', p),
  mine: (storeId, token) => call(storeId, '/mine', token),
  accept: (storeId, token, id) => call(storeId, `/mine/${id}/accept`, token, 'POST', {}),
  requestReturn: (storeId, token, id, mode) => call(storeId, `/mine/${id}/return`, token, 'POST', { mode }),
  handedToCourier: (storeId, token, id, tracking) => call(storeId, `/mine/${id}/handed-to-courier`, token, 'POST', { tracking }),
  refundDetails: (storeId, token, id, body) => call(storeId, `/mine/${id}/refund-details`, token, 'POST', body),
  linkOrder: (storeId, token, id, orderId) => call(storeId, `/mine/${id}/link-order`, token, 'POST', { orderId }),
  withdraw: (storeId, token, id) => call(storeId, `/mine/${id}/withdraw`, token, 'POST', {}),
};
