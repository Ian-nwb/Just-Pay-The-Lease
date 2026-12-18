import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'jptl_token';
const USER_KEY = 'jptl_user';
const TIMEOUT_MS = 60_000; // the hosted API can take a while to wake up

/*
 * EXPO_PUBLIC_API_URL wins. In development without it, use the computer running
 * `expo start` (a phone's "localhost" is the phone itself).
 */
function resolveBaseUrl() {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, '');
  const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && devHost) return `http://${devHost}:8000/api`;
  throw new Error('EXPO_PUBLIC_API_URL is not set. See apps/mobile/README.md.');
}
const BASE_URL = resolveBaseUrl();

let token = null;
let onSessionExpired = () => {};
export const setSessionExpiredHandler = (handler) => { onSessionExpired = handler; };

/* Login lives in the device keystore/keychain, so it survives closing the app. */
export const session = {
  async restore() {
    try {
      const [savedToken, savedUser] = await Promise.all([SecureStore.getItemAsync(TOKEN_KEY), SecureStore.getItemAsync(USER_KEY)]);
      token = savedToken;
      return savedToken && savedUser ? JSON.parse(savedUser) : null;
    } catch {
      await session.clear(); // unreadable, e.g. restored from another device's backup
      return null;
    }
  },
  async save(nextToken, user) {
    token = nextToken;
    await Promise.all([SecureStore.setItemAsync(TOKEN_KEY, nextToken), session.saveUser(user)]);
  },
  saveUser({ id, firstName, lastName, email, phone, role }) {
    return SecureStore.setItemAsync(USER_KEY, JSON.stringify({ id, firstName, lastName, email, phone, role }));
  },
  async clear() {
    token = null;
    await Promise.allSettled([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(USER_KEY)]);
  },
};

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status; // undefined when the server was never reached
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const sentToken = token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response;
  let data;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(sentToken ? { Authorization: `Bearer ${sentToken}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    data = await response.json().catch(() => null);
  } catch {
    throw new ApiError('Can’t reach JPTL. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    // Only a rejected session signs the user out, not a wrong password on sign in.
    if (response.status === 401 && sentToken && sentToken === token) onSessionExpired();
    throw new ApiError(data?.message || 'Something went wrong. Please try again.', response.status);
  }
  return data;
}

export const authApi = {
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password, portal: 'tenant', client: 'mobile' } }),
  verifyCode: (challengeToken, code) => request('/auth/2fa/verify', { method: 'POST', body: { challengeToken, code, client: 'mobile' } }),
  resendCode: (challengeToken) => request('/auth/2fa/resend', { method: 'POST', body: { challengeToken } }),
  me: async () => (await request('/auth/me')).user,
  logout: () => request('/auth/logout', { method: 'POST' }),
};

export const residentApi = {
  dashboard: async () => (await request('/tenant/dash')).data,
  payments: async () => (await request('/tenant/payments')).data,
};
