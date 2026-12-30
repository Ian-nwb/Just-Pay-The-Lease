/**
 * JPTL Unified API Service Layer
 * Interacts with the backend Express API using Bearer tokens and sessionStorage.
 */

import { fetchConcurrent } from './workerClient';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const tokenStorage = {
  getToken: () => {
    try {
      return sessionStorage.getItem('jptl_token');
    } catch {
      return null;
    }
  },
  setToken: (token) => {
    try {
      if (token) sessionStorage.setItem('jptl_token', token);
      else sessionStorage.removeItem('jptl_token');
    } catch (e) {
      console.error('Failed to write token to sessionStorage', e);
    }
  },
  getUser: () => {
    try {
      const raw = sessionStorage.getItem('jptl_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setUser: (user) => {
    try {
      if (user) sessionStorage.setItem('jptl_user', JSON.stringify(user));
      else sessionStorage.removeItem('jptl_user');
    } catch (e) {
      console.error('Failed to write user to sessionStorage', e);
    }
  },
  clearAuth: () => {
    try {
      sessionStorage.removeItem('jptl_token');
      sessionStorage.removeItem('jptl_user');
    } catch (e) {
      console.error('Failed to clear sessionStorage', e);
    }
  },
};

/**
 * Low-level HTTP client wrapper
 */
async function request(endpoint, options = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
  
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const token = tokenStorage.getToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const config = {
    method: options.method || 'GET',
    headers,
    credentials: 'include', // Include cookies if present
    ...options,
  };

  if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    config.body = JSON.stringify(options.body);
  }

  // If body is FormData, delete Content-Type so browser sets boundary automatically
  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  try {
    const res = await fetch(url, config);
    let data = null;
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const text = await res.text();
      data = { text };
    }

    if (!res.ok) {
      if (res.status === 503) {
        window.dispatchEvent(
          new CustomEvent('jptl-maintenance-active', {
            detail: { message: data?.message || 'Platform is currently undergoing scheduled maintenance.' },
          })
        );
      }
      const errorMessage = data?.message || data?.error || `Request failed with status ${res.status}`;
      const err = new Error(errorMessage);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  } catch (err) {
    // If unauthorized / token expired, handle gracefully
    // Session no longer valid (expired, account deactivated, or deleted): clear it
    // and let AuthContext send the user back to sign in. Login and 2FA steps are excluded.
    if (err.status === 401 && !/\/auth\/(login|superadmin\/login|2fa\/verify|2fa\/resend|superadmin\/2fa\/verify|change-password|2fa\/disable)/.test(endpoint)) {
      tokenStorage.clearAuth();
      window.dispatchEvent(new CustomEvent('jptl-session-expired'));
    }
    throw err;
  }
}

export const systemApi = {
  getStatus: () => request('/system/status'),
};


/** Downloads a file from the API (with the session token) and saves it under the server's file name. */
export async function downloadApiFile(endpoint, fallbackName = 'download') {
  const token = tokenStorage.getToken();
  const res = await fetch(`${API_BASE_URL}${endpoint}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || 'The file could not be downloaded.');
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Acknowledgement receipt PDFs. `receiptId` picks one payment on the bill; default: the latest. */
const receiptQuery = (receiptId) => (receiptId ? `?receipt=${encodeURIComponent(receiptId)}` : '');
export const receiptApi = {
  tenant: (paymentId, receiptId) => downloadApiFile(`/tenant/payments/${paymentId}/receipt.pdf${receiptQuery(receiptId)}`, 'receipt.pdf'),
  landlord: (paymentId, receiptId) => downloadApiFile(`/landlord/rentroll/${paymentId}/receipt.pdf${receiptQuery(receiptId)}`, 'receipt.pdf'),
};

export const api = {
  get: (endpoint, options) => request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => request(endpoint, { ...options, method: 'POST', body }),
  put: (endpoint, body, options) => request(endpoint, { ...options, method: 'PUT', body }),
  patch: (endpoint, body, options) => request(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options) => request(endpoint, { ...options, method: 'DELETE' }),
};

/** Keeps an event stream open until it drops or is aborted. onEvent(name, data) runs for each event. */
async function readStream(endpoint, { signal, onOpen, onEvent }) {
  const token = tokenStorage.getToken();
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: { Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    credentials: 'include',
    signal,
  });
  if (!response.ok || !response.body) throw new Error('Could not connect to live updates.');
  onOpen?.();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (!signal?.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      const field = (name) => block.split('\n').find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1).trim();
      const data = field('data');
      if (!data) continue;
      try { onEvent(field('event') || 'message', JSON.parse(data)); } catch { /* Ignore malformed stream events. */ }
    }
  }
}

export const workspaceMessagesApi = {
  stream: ({ onEvent, ...options }) => readStream('/workspace/messages/stream', { ...options, onEvent: (_name, data) => onEvent(data) }),
  getContacts: () => api.get('/workspace/messages/contacts'),
  getThreads: () => api.get('/workspace/messages/threads'),
  createThread: (data) => api.post('/workspace/messages/threads', data),
  getThread: (id, before) => api.get(`/workspace/messages/threads/${id}${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  sendMessage: (id, formData) => api.post(`/workspace/messages/threads/${id}/messages`, formData),
  getInquiries: () => api.get('/workspace/messages/inquiries'),
  getInquiry: (id) => api.get(`/workspace/messages/inquiries/${id}`),
  replyToInquiry: (id, body) => api.post(`/workspace/messages/inquiries/${id}/messages`, { body }),
  setInquiryClosed: (id, closed) => api.patch(`/workspace/messages/inquiries/${id}`, { closed }),
  deleteInquiry: (id) => api.delete(`/workspace/messages/inquiries/${id}`),
};

const complianceStreamApi = {
  streamComplianceReminders: ({ signal, onReminder }) => readStream('/notifications/stream', {
    signal, onEvent: (name, data) => { if (name === 'compliance-expiration-reminder') onReminder?.(data); },
  }),
};

/* -------------------------------------------------------------
 * Auth API
 * ------------------------------------------------------------- */
/* -------------------------------------------------------------
 * Billing API (PayMongo; each feature is off until configured server-side)
 * ------------------------------------------------------------- */
export const billingApi = {
  getConfig: () => api.get('/billing/config'),
  getSubscription: () => api.get('/billing/subscription'),
  startCheckout: () => api.post('/billing/subscription/checkout'),
  setCancel: (cancel) => api.patch('/billing/subscription/cancel', { cancel }),
  getPayouts: () => api.get('/billing/payouts'),
  savePayoutAccount: (data) => api.put('/billing/payouts/account', data),
  requestPayout: () => api.post('/billing/payouts'),
  createQrPh: (paymentId) => api.post(`/billing/rent/${paymentId}/qrph`),
  getQrPhStatus: (collectionId) => api.get(`/billing/rent/collections/${collectionId}`),
};

export const authApi = {
  login: async (credentials) => {
    const res = await api.post('/auth/login', credentials);
    // Two-factor on: no session yet, the caller must submit a code with this challenge.
    if (res.twoFactorRequired) return { twoFactorRequired: true, challengeToken: res.challengeToken, method: res.method || 'totp' };
    const token = res.token || res.data?.token;
    const user = res.user || res.data?.user || (res.role ? { role: res.role, email: credentials.email } : null);
    if (token) tokenStorage.setToken(token);
    if (user) tokenStorage.setUser(user);
    return { token, user, role: user?.role || res.role };
  },

  verifyTwoFactor: async ({ challengeToken, code, email }) => {
    const res = await api.post('/auth/2fa/verify', { challengeToken, code });
    const token = res.token || res.data?.token;
    const user = res.user || res.data?.user || (res.role ? { role: res.role, email } : null);
    if (token) tokenStorage.setToken(token);
    if (user) tokenStorage.setUser(user);
    return { token, user, role: user?.role || res.role };
  },
  getTwoFactorStatus: () => api.get('/auth/2fa'),
  beginTwoFactorSetup: () => api.post('/auth/2fa/setup'),
  enableTwoFactor: (code) => api.post('/auth/2fa/enable', { code }),
  disableTwoFactor: (password, code) => api.post('/auth/2fa/disable', { password, code }),
  beginEmailTwoFactor: () => api.post('/auth/2fa/email/setup'),
  enableEmailTwoFactor: (code) => api.post('/auth/2fa/email/enable', { code }),
  sendTwoFactorDisableCode: () => api.post('/auth/2fa/email/disable-code'),
  resendTwoFactorCode: (challengeToken) => api.post('/auth/2fa/resend', { challengeToken }),

  signup: async (data) => {
    return api.post('/auth/signup', data);
  },

  /** Self-service tenant account (Market). Sign in with login() afterwards. */
  signupTenant: (data) => api.post('/auth/signup/tenant', data),

  verifyEmail: (data) => api.post('/auth/verify-email', data),
  resendVerification: () => api.post('/auth/resend-verification'),

  /** Multi-role accounts: a new session in another role, or add hosting to this account. */
  switchRole: async (role) => {
    const res = await api.post('/auth/switch-role', { role });
    if (res.token) tokenStorage.setToken(res.token);
    if (res.user) tokenStorage.setUser(res.user);
    return res;
  },
  stopHosting: async () => {
    const res = await api.post('/auth/stop-hosting');
    if (res.token) tokenStorage.setToken(res.token);
    if (res.user) tokenStorage.setUser(res.user);
    return res;
  },
  startHosting: async () => {
    const res = await api.post('/auth/start-hosting');
    if (res.token) tokenStorage.setToken(res.token);
    if (res.user) tokenStorage.setUser(res.user);
    return res;
  },

  getMe: async () => {
    const res = await api.get('/auth/me');
    const user = res.user || res.data?.user || res.data;
    if (user) tokenStorage.setUser(user);
    return user;
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network errors on logout
    } finally {
      tokenStorage.clearAuth();
    }
  },

  forgotPassword: (email) =>
    request('/auth/forgot-password', { method: 'POST', body: { email } }),

  resetPassword: (token, newPassword) =>
    request('/auth/reset-password', { method: 'POST', body: { token, newPassword } }),

  updateProfile: async (data) => {
    const res = await api.patch('/auth/profile', data);
    const updated = res.data?.user || res.user || res.data;
    if (updated) tokenStorage.setUser(updated);
    return res;
  },

  changePassword: async (data) => {
    return api.patch('/auth/change-password', data);
  },

  uploadAvatar: async (file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    const res = await request('/auth/avatar', {
      method: 'POST',
      body: formData,
    });
    const updated = res.user || res.data?.user;
    if (updated) tokenStorage.setUser(updated);
    return res;
  },

  removeAvatar: async () => {
    const res = await request('/auth/avatar', {
      method: 'DELETE',
    });
    const updated = res.user || res.data?.user;
    if (updated) tokenStorage.setUser(updated);
    return res;
  },
};

// In-flight prefetch promise store to deduplicate across login/navigation
const inFlightPrefetches = new Map();

export const prefetchStore = {
  fetch: (key, fetcher) => {
    if (!inFlightPrefetches.has(key)) {
      const p = fetcher().catch((err) => {
        inFlightPrefetches.delete(key);
        throw err;
      });
      inFlightPrefetches.set(key, p);
    }
    return inFlightPrefetches.get(key);
  },
  get: (key) => inFlightPrefetches.get(key) || null,
  clear: (key) => inFlightPrefetches.delete(key),
};

/* -------------------------------------------------------------
 * Landlord API
 * ------------------------------------------------------------- */
/** Fetch a file with the signed-in user's token. */
async function fetchFile(endpoint) {
  const token = tokenStorage.getToken();
  const response = await fetch(`${API_BASE_URL}${endpoint}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || 'Could not load the file');
  return response;
}

/** The portal for companies that lease land. */
export const companyApi = {
  getPortal: () => api.get('/business'),
  addLease: (data) => api.post('/business/leases', data),
  updateLease: (id, data) => api.put(`/business/leases/${id}`, data),
  removeLease: (id) => api.delete(`/business/leases/${id}`),
  updateCompany: (id, data) => api.put(`/business/companies/${id}`, data),
  getDocumentFile: async (id, signed) => (await fetchFile(`/business/documents/${id}/file${signed ? '?signed=1' : ''}`)).blob(),
  signDocument: (id, data) => api.post(`/business/documents/${id}/sign`, data),
  sendProof: (billId, formData) => api.post(`/business/bills/${billId}/proofs`, formData),
  getProofReceipt: async (id) => (await fetchFile(`/business/proofs/${id}/receipt`)).blob(),
};

/** Land that owners advertise publicly. Needs no sign-in. */
const query = (filters) => new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null));

/** Homes for rent, and the renter's side of a conversation. `key` is the private part of their link. */
export const homeApi = {
  search: (filters = {}) => api.get(`/homes?${query(filters)}`),
  get: (id) => api.get(`/homes/${encodeURIComponent(id)}`),
  inquire: (id, data) => api.post(`/homes/${encodeURIComponent(id)}/inquiries`, data),
  getConversation: (key) => api.get(`/homes/inquiries/${encodeURIComponent(key)}`),
  sendMessage: (key, body) => api.post(`/homes/inquiries/${encodeURIComponent(key)}/messages`, { body }),
};

/** Host ID check: a government ID photo and a selfie, reviewed by JPTL before listings go public. */
export const verificationApi = {
  getMine: () => api.get('/verification/me'),
  submit: ({ idType, legalName, idFront, idBack, selfie }) => {
    const body = new FormData();
    body.append('idType', idType);
    body.append('legalName', legalName);
    body.append('consent', 'true');
    body.append('idFront', idFront);
    if (idBack) body.append('idBack', idBack);
    body.append('selfie', selfie);
    return api.post('/verification', body);
  },
};

/** Every home and parcel the landlord can advertise. */
export const getMyListings = () => api.get('/landlord/listings');

/** The landlord's advert for one unit. */
export const homeListingApi = {
  get: (unitId) => api.get(`/landlord/properties/units/${unitId}/listing`),
  save: (unitId, data) => api.put(`/landlord/properties/units/${unitId}/listing`, data),
  addPhoto: (unitId, file) => {
    const body = new FormData();
    body.append('photo', file);
    return api.post(`/landlord/properties/units/${unitId}/photos`, body);
  },
  removePhoto: (unitId, photoId) => api.delete(`/landlord/properties/units/${unitId}/photos/${photoId}`),
};

export const listingApi = {
  search: (filters = {}) => api.get(`/listings?${query(filters)}`),
  get: (id) => api.get(`/listings/${encodeURIComponent(id)}`),
  inquire: (id, data) => api.post(`/listings/${encodeURIComponent(id)}/inquiries`, data),
};

export const landApi = {
  uploadDocument: (formData) => api.post('/landlord/land/documents', formData),
  updateDocument: (id, data) => api.put(`/landlord/land/documents/${id}`, data),
  removeDocument: (id) => api.delete(`/landlord/land/documents/${id}`),
  getDocumentFile: async (id, signed) => (await fetchFile(`/landlord/land/documents/${id}/file${signed ? '?signed=1' : ''}`)).blob(),
  requestSigning: (id) => api.post(`/landlord/land/documents/${id}/signing`),
  withdrawSigning: (id) => api.delete(`/landlord/land/documents/${id}/signing`),
  signDocument: (id, data) => api.post(`/landlord/land/documents/${id}/sign`, data),
  saveListing: (parcelId, data) => api.put(`/landlord/land/parcels/${parcelId}/listing`, data),
  markParcelSold: (parcelId, data) => api.post(`/landlord/land/parcels/${parcelId}/sold`, data),
  unmarkParcelSold: (parcelId) => api.delete(`/landlord/land/parcels/${parcelId}/sold`),
  addListingPhoto: (parcelId, file) => {
    const body = new FormData();
    body.append('photo', file);
    return api.post(`/landlord/land/parcels/${parcelId}/photos`, body);
  },
  removeListingPhoto: (parcelId, photoId) => api.delete(`/landlord/land/parcels/${parcelId}/photos/${photoId}`),
  createInquiry: (data) => api.post('/landlord/land/inquiries', data),
  updateInquiry: (id, data) => api.put(`/landlord/land/inquiries/${id}`, data),
  removeInquiry: (id) => api.delete(`/landlord/land/inquiries/${id}`),
  addInquiryNote: (id, data) => api.post(`/landlord/land/inquiries/${id}/notes`, data),
  companyFromInquiry: (id) => api.post(`/landlord/land/inquiries/${id}/company`),
  getPortfolio: () => api.get('/landlord/land'),
  createSite: (data) => api.post('/landlord/land/sites', data),
  updateSite: (id, data) => api.put(`/landlord/land/sites/${id}`, data),
  removeSite: (id) => api.delete(`/landlord/land/sites/${id}`),
  createParcel: (siteId, data) => api.post(`/landlord/land/sites/${siteId}/parcels`, data),
  updateParcel: (id, data) => api.put(`/landlord/land/parcels/${id}`, data),
  removeParcel: (id) => api.delete(`/landlord/land/parcels/${id}`),
  createBusiness: (data) => api.post('/landlord/land/businesses', data),
  updateBusiness: (id, data) => api.put(`/landlord/land/businesses/${id}`, data),
  previewLease: (data) => api.post('/landlord/land/leases/preview', data),
  createLease: (data) => api.post('/landlord/land/leases', data),
  updateLease: (id, data) => api.put(`/landlord/land/leases/${id}`, data),
  terminateLease: (id, data) => api.post(`/landlord/land/leases/${id}/terminate`, data),
  cancelLease: (id) => api.delete(`/landlord/land/leases/${id}`),
  addBillPayment: (id, data) => api.post(`/landlord/land/bills/${id}/payments`, data),
  removeBillPayment: (id, paymentId) => api.delete(`/landlord/land/bills/${id}/payments/${paymentId}`),
  setBillCertificate: (id, received) => api.put(`/landlord/land/bills/${id}/certificate`, { received }),
  cancelBill: (id, data) => api.post(`/landlord/land/bills/${id}/cancel`, data),
  reissueBill: (id) => api.post(`/landlord/land/bills/${id}/reissue`, {}),
  exportBills: async () => {
    const response = await fetchFile('/landlord/land/bills/export');
    return { blob: await response.blob(), filename: /filename="([^"]+)"/.exec(response.headers.get('content-disposition') || '')?.[1] || 'land-bills.csv' };
  },
  recordRefund: (id, data) => api.put(`/landlord/land/bills/${id}/refund`, data),
  undoRefund: (id) => api.delete(`/landlord/land/bills/${id}/refund`),
  setBillInvoice: (id, data) => api.put(`/landlord/land/bills/${id}/invoice`, data),
  previewTermination: (id, data) => api.post(`/landlord/land/leases/${id}/terminate/preview`, data),
  returnDeposit: (id, data) => api.put(`/landlord/land/leases/${id}/deposit-return`, data),
  undoDepositReturn: (id) => api.delete(`/landlord/land/leases/${id}/deposit-return`),
  inviteLogin: (businessId, data) => api.post(`/landlord/land/businesses/${businessId}/logins`, data),
  removeLogin: (id) => api.delete(`/landlord/land/logins/${id}`),
  reviewProof: (id, data) => api.post(`/landlord/land/proofs/${id}/review`, data),
  getProofReceipt: async (id) => (await fetchFile(`/landlord/land/proofs/${id}/receipt`)).blob(),
  createPermit: (leaseId, data) => api.post(`/landlord/land/leases/${leaseId}/permits`, data),
  updatePermit: (id, data) => api.put(`/landlord/land/permits/${id}`, data),
  removePermit: (id) => api.delete(`/landlord/land/permits/${id}`),
};

export const landlordApi = {
  getDashboard: () => api.get('/landlord/dash'),
  askAssistant: (question) => api.post('/landlord/assistant/ask', { question }),
  getAssistantSuggestions: () => api.get('/landlord/assistant/suggestions'),
  
  /** Singular consolidated endpoint – 1 HTTP call for all dashboard data */
  getDashInit: () => {
    const existing = prefetchStore.get('landlord_dash_init');
    if (existing) {
      prefetchStore.clear('landlord_dash_init');
      return existing;
    }
    return api.get('/landlord/dash/init');
  },

  /** Prefetches landlord dashboard data during login transition */
  prefetchDashInit: () => {
    return prefetchStore.fetch('landlord_dash_init', () => api.get('/landlord/dash/init'));
  },
  
  getProperties: () => api.get('/landlord/properties'),
  createProperty: (data) => api.post('/landlord/properties', data),
  updateProperty: (id, data) => api.put(`/landlord/properties/${id}`, data),
  updatePropertyImage: (id, formData) => api.post(`/landlord/properties/${id}/image`, formData),
  deleteProperty: (id, force = false) => api.delete(`/landlord/properties/${id}${force ? '?force=true' : ''}`),
  
  createUnit: (propertyId, data) => api.post(`/landlord/properties/${propertyId}/units`, data),
  deleteUnit: (propertyId, unitId) => api.delete(`/landlord/properties/${propertyId}/units/${unitId}`),
  
  getTickets: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/landlord/tickets${qs ? '?' + qs : ''}`);
  },
  uploadTicketPhotos: async (files) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('photos', file));
    const token = tokenStorage.getToken();
    const res = await fetch(`${API_BASE_URL}/landlord/tickets/upload-photos`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.message || 'Photo upload failed');
    return data; // { success: true, photoUrls: [...] }
  },
  createTicket: (data) => api.post('/landlord/tickets', data),
  updateTicketStatus: (id, status, notes) => api.patch(`/landlord/tickets/${id}/status`, { status, notes }),
  assignTechnician: (id, technicianData) => api.patch(`/landlord/tickets/${id}/assign`, technicianData),
  deleteTicket: (id) => api.delete(`/landlord/tickets/${id}`),

  getRentRoll: () => api.get('/landlord/rentroll'),
  getPaymentOptions: () => api.get('/landlord/payment-options'),
  createPaymentOption: (formData) => api.post('/landlord/payment-options', formData),
  updatePaymentOption: (id, formData) => api.put(`/landlord/payment-options/${id}`, formData),
  setPaymentOptionActive: (id, isActive) => api.patch(`/landlord/payment-options/${id}/active`, { isActive }),
  remindTenant: (id) => api.post(`/landlord/rentroll/${id}/remind`),
  reviewPayment: (id, data) => api.patch(`/landlord/rentroll/${id}/review`, data),
  getIncomeSummary: ({ month = '', propertyId = '' } = {}) => api.get(`/landlord/reports/income-summary?month=${encodeURIComponent(month)}&propertyId=${encodeURIComponent(propertyId)}`),
  downloadReport: async (report, { month = '', propertyId = '' } = {}) => {
    const token = tokenStorage.getToken();
    const response = await fetch(`${API_BASE_URL}/landlord/reports/${report}/export?month=${encodeURIComponent(month)}&propertyId=${encodeURIComponent(propertyId)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || 'Could not download report');
    const filename = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') || '')?.[1] || `${report}.csv`;
    return { blob: await response.blob(), filename };
  },
  getUtilityBills: () => api.get('/landlord/utility-bills'),
  createUtilityBill: (data) => api.post('/landlord/utility-bills', data),
  setUtilityChargeMode: (data) => api.patch('/landlord/utility-bills/charge-mode', data),
  getUtilitySetup: (propertyId, utilityType) => api.get(`/landlord/utility-bills/setup?propertyId=${encodeURIComponent(propertyId)}&utilityType=${encodeURIComponent(utilityType)}`),
  setUnitUtilityMode: (unitId, data) => api.patch(`/landlord/utility-bills/units/${unitId}`, data),
  adjustUtilityAllocation: (id, allocationId, data) => api.patch(`/landlord/utility-bills/${id}/allocations/${allocationId}`, data),
  postUtilityBill: (id) => api.post(`/landlord/utility-bills/${id}/post`),
  voidUtilityBill: (id, reason) => api.post(`/landlord/utility-bills/${id}/void`, { reason }),
  reversePaymentAllocation: (id, allocationId, reason) => api.patch(`/landlord/rentroll/${id}/allocations/${allocationId}/reverse`, { reason }),
  getPaymentIous: (id) => api.get(`/landlord/rentroll/${id}/ious`),
  reviewIou: (id, data) => api.patch(`/landlord/rentroll/ious/${id}/review`, data),
  getExpenses: () => api.get('/landlord/expenses'), // this month's
  addExpense: (data) => api.post('/landlord/expenses', data),
  removeExpense: (id) => api.delete(`/landlord/expenses/${id}`),
  getInventory: () => api.get('/landlord/inventory'),
  createInventoryItem: (formData) => api.post('/landlord/inventory', formData),
  getPaymentEvidence: async (id) => {
    const token = tokenStorage.getToken();
    const res = await fetch(`${API_BASE_URL}/landlord/rentroll/${id}/evidence`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
    if (!res.ok) throw new Error('Could not load payment receipt');
    return res.blob();
  },
  
  getTenants: () => api.get('/landlord/tenantdirectory'),
  getStaff: () => api.get('/landlord/staff'),
  getTechnicians: () => api.get('/landlord/staff/technicians'),
  inviteStaff: (data) => api.post('/landlord/staff', data),
  updateStaffAccess: (id, data) => api.put(`/landlord/staff/${id}`, data),
  deactivateStaff: (id) => api.delete(`/landlord/staff/${id}`),
  reactivateStaff: (id) => api.patch(`/landlord/staff/${id}/reactivate`),
  createTenant: (data) => api.post('/landlord/tenantdirectory', data),
  reviewTenantApproval: (id, decision) => api.patch(`/landlord/tenantdirectory/${id}/approval`, { decision }),
  updateTenant: (id, data) => api.put(`/landlord/tenantdirectory/${id}`, data),
  deleteTenant: (id) => api.delete(`/landlord/tenantdirectory/${id}`),
  
  getDocuments: () => api.get('/landlord/documents'),
  getComplianceReminderSettings: () => api.get('/landlord/documents/reminder-settings'),
  updateComplianceReminderSettings: (noticeLeadTimeDays) => api.patch('/landlord/documents/reminder-settings', { noticeLeadTimeDays }),
  updateDocumentStatus: (id, status, rejectionReason) => 
    api.patch(`/landlord/documents/${id}/verify`, { status, rejectionReason }),
  setDocumentSignaturePlacement: (id, data) => api.patch(`/landlord/documents/${id}/signature-placement`, data),
  getSignatureImage: async (id, role) => {
    const token = tokenStorage.getToken();
    const response = await fetch(`${API_BASE_URL}/landlord/documents/${id}/signature-image/${role}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
    if (!response.ok) throw new Error('Signature image unavailable');
    return response.blob();
  },
  signAsLandlord: (id, signedName, signatureImage) => api.post(`/landlord/documents/${id}/signature`, { signedName, signatureImage }),
  uploadLeasePdf: (formData) => api.post('/landlord/documents/lease-pdf', formData),
  getPolicies: () => api.get('/landlord/documents/policies'),
  publishPolicy: (formData) => api.post('/landlord/documents/policies', formData),
  archivePolicy: (id) => api.patch(`/landlord/documents/policies/${id}/archive`),
  getPolicyFile: async (id) => {
    const token = tokenStorage.getToken();
    const response = await fetch(`${API_BASE_URL}/landlord/documents/policies/${id}/file`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
    if (!response.ok) throw new Error('Could not load policy PDF');
    return response.blob();
  },
  getLandlordDocumentFile: async (id, version) => {
    const token = tokenStorage.getToken();
    const response = await fetch(`${API_BASE_URL}/landlord/documents/${id}/file${version === 'signed' ? '?version=signed' : ''}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
    if (!response.ok) throw new Error('Could not load uploaded PDF');
    return response.blob();
  },

  getVendors: () => api.get('/landlord/vendors'),
  createVendor: (data) => api.post('/landlord/vendors', data),
  updateVendor: (id, data) => api.patch(`/landlord/vendors/${id}`, data),
  deleteVendor: (id) => api.delete(`/landlord/vendors/${id}`),

  getAuditLogs: () => api.get('/landlord/audit-logs'),

  getAnnouncements: () => api.get('/landlord/announcements'),
  createAnnouncement: (data) => api.post('/landlord/announcements', data),
  deleteAnnouncement: (id) => api.delete(`/landlord/announcements/${id}`),

  getOnboardingStatus: () => api.get('/landlord/onboarding/status'),
  completeOnboarding: (data) => api.post('/landlord/onboarding/complete', data),

  // Lease Extensions
  getLeaseExtensions: (status = 'all') => api.get(`/landlord/lease-extensions?status=${status}`),
  reviewLeaseExtension: (leaseId, extensionId, data) =>
    api.patch(`/landlord/lease-extensions/${leaseId}/${extensionId}`, data),
  getManagedLeases: () => api.get('/landlord/lease/extensions'),
  reviewEarlyLeaseEnd: (leaseId, requestId, data) => api.patch(`/landlord/lease/${leaseId}/termination-requests/${requestId}/review`, data),
  getEvictionNotices: () => api.get('/landlord/eviction-notices'),
  issueEvictionNotice: (data) => api.post('/landlord/eviction-notices', data),
  cancelEvictionNotice: (noticeId, reason = '') => api.patch(`/landlord/eviction-notices/${noticeId}/cancel`, { reason }),
  deleteCanceledEvictionNotice: (noticeId) => api.delete(`/landlord/eviction-notices/${noticeId}`),
  evictOverride: (leaseId, reason) => api.post(`/landlord/eviction-notices/${leaseId}/override`, { reason }),

  getConcurrentDashboardData: () => {
    return fetchConcurrent([
      { key: 'dash', endpoint: '/landlord/dash' },
      { key: 'properties', endpoint: '/landlord/properties' },
      { key: 'tickets', endpoint: '/landlord/tickets' },
      { key: 'tenants', endpoint: '/landlord/tenantdirectory' },
      { key: 'documents', endpoint: '/landlord/documents' },
      { key: 'rentroll', endpoint: '/landlord/rentroll' },
      { key: 'announcements', endpoint: '/landlord/announcements' },
    ]);
  },
};

/* -------------------------------------------------------------
 * Tenant API
 * ------------------------------------------------------------- */
export const tenantApi = {
  getDashboard: () => api.get('/tenant/dash'),
  
  getLease: () => api.get('/tenant/lease'),
  requestEarlyLeaseEnd: (data) => api.post('/tenant/lease/end-early', data),
  getEvictionNotices: () => api.get('/tenant/eviction-notices'),

  getPayments: () => api.get('/tenant/payments'),
  getInventory: () => api.get('/tenant/inventory'),
  respondInventory: (id, response, note) => api.patch(`/tenant/inventory/${id}/response`, { response, note }),
  getPaymentOptions: () => api.get('/tenant/payments/options'),
  getOrCreateCurrentRentInvoice: () => api.post('/tenant/payments/current-invoice', {}),
  createAdvanceRentInvoice: (monthsAhead) => api.post('/tenant/payments/advance-invoice', { monthsAhead }),
  discardAdvanceRentDraft: (id) => api.delete(`/tenant/payments/${id}/advance-draft`),
  submitPaymentEvidence: (id, formData) => api.post(`/tenant/payments/${id}/submit`, formData),
  submitOnsitePayment: (id, data) => api.post(`/tenant/payments/${id}/pay-onsite`, data),
  requestIou: (id, data) => api.post(`/tenant/payments/${id}/ious`, data),
  getIous: () => api.get('/tenant/payments/ious'),
  payRent: (data) => api.post('/tenant/payments/pay', data),
  payInAdvance: (data) => api.post('/tenant/payments/pay-advance', data),
  getPaymentMethods: () => api.get('/tenant/payments/methods'),
  addPaymentMethod: (data) => api.post('/tenant/payments/methods', data),
  deletePaymentMethod: (id) => api.delete(`/tenant/payments/methods/${id}`),
  toggleAutoPay: (autoPay) => api.patch('/tenant/payments/autopay', { autoPay }),
  getReceipt: (id) => api.get(`/tenant/payments/${id}/receipt`),

  requestLeaseExtension: (data) => api.post('/tenant/lease/extension', data),
  getLeaseDocument: () => api.get('/tenant/lease/document'),

  getTickets: () => api.get('/tenant/tickets'),
  createTicket: (data) => api.post('/tenant/tickets', data),
  deleteTicket: (id) => api.delete(`/tenant/tickets/${id}`),
  updateTicketAccess: (id, data) => api.patch(`/tenant/tickets/${id}/access`, data),
  uploadPhotos: async (files) => {
    const formData = new FormData();
    files.forEach((f) => formData.append('photos', f));
    const token = tokenStorage.getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(`${API_BASE_URL}/tenant/tickets/upload-photos`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.message || 'Photo upload failed');
    return data;
  },
  cancelTicket: (id) => api.patch(`/tenant/tickets/${id}/cancel`),
  addTicketComment: (id, text) => api.post(`/tenant/tickets/${id}/comments`, { text }),

  getDocuments: () => api.get('/tenant/documents'),
  uploadDocument: (data) => api.post('/tenant/documents', data),
  signLeaseDocument: (id, signedName, signatureImage) => api.post(`/tenant/documents/${id}/signature`, { signedName, signatureImage }),
  getPolicies: () => api.get('/tenant/documents/policies'),
  getPolicyFile: async (id) => {
    const token = tokenStorage.getToken();
    const response = await fetch(`${API_BASE_URL}/tenant/documents/policies/${id}/file`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
    if (!response.ok) throw new Error('Could not load policy PDF');
    return response.blob();
  },
  getTenantDocumentFile: async (id, version) => {
    const token = tokenStorage.getToken();
    const response = await fetch(`${API_BASE_URL}/tenant/documents/${id}/file${version === 'signed' ? '?version=signed' : ''}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
    if (!response.ok) throw new Error('Could not load uploaded document');
    return response.blob();
  },

  getVehicles: () => api.get('/tenant/vehicles'),
  addVehicle: (data) => api.post('/tenant/vehicles', data),
  deleteVehicle: (id) => api.delete(`/tenant/vehicles/${id}`),

  getAnnouncements: () => api.get('/tenant/announcements'),

  /** Singular consolidated endpoint – 1 HTTP call for all portal data */
  getPortalInit: () => {
    const existing = prefetchStore.get('tenant_portal_init');
    if (existing) {
      prefetchStore.clear('tenant_portal_init');
      return existing;
    }
    return api.get('/tenant/dash/init');
  },

  /** Prefetches tenant portal data during login transition */
  prefetchPortalInit: () => {
    return prefetchStore.fetch('tenant_portal_init', () => api.get('/tenant/dash/init'));
  },

  getConcurrentPortalData: () => {
    return fetchConcurrent([
      { key: 'dash', endpoint: '/tenant/dash' },
      { key: 'payments', endpoint: '/tenant/payments' },
      { key: 'tickets', endpoint: '/tenant/tickets' },
      { key: 'announcements', endpoint: '/tenant/announcements' },
      { key: 'lease', endpoint: '/tenant/lease' },
    ]);
  },
};

export { fetchConcurrent };

/* -------------------------------------------------------------
 * Notification API
 * ------------------------------------------------------------- */
export const notificationApi = {
  ...complianceStreamApi,
  streamLive: (options) => readStream('/notifications/stream', options),
  getNotifications: () => api.get('/notifications'),
  getVapidKey: () => api.get('/notifications/vapid-key'),
  markAsRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllAsRead: () => api.patch('/notifications/read-all'),
  clearAll: () => api.delete('/notifications/clear-all'),
  clearOne: (id) => api.delete(`/notifications/${id}`),
  subscribePush: (subscription) => api.post('/notifications/subscribe', { subscription }),
};

export const staffApi = {
  getDashboard: () => api.get('/staff/dashboard'),
  createTenantRequest: (data) => api.post('/landlord/tenantdirectory', data),
};
