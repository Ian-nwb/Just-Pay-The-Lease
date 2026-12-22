/**
 * JPTL Market API (/api/market). Public reads work signed out; the server adds the
 * caller's vote and bookmark state when a session token is present.
 */
import { api } from './api';

function query(params = {}) {
  const entries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0))
    .map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : String(value)]);
  const search = new URLSearchParams(entries).toString();
  return search ? `?${search}` : '';
}

const data = (promise) => promise.then((res) => res.data);

export const marketApi = {
  // Feed posts
  listPosts: ({ cursor, sort, q } = {}) => data(api.get(`/market/posts${query({ cursor, sort, q })}`)),
  getPost: (id) => data(api.get(`/market/posts/${id}`)),
  recordActivity: (body) => data(api.post('/market/activity', body)),
  listMyPosts: () => data(api.get('/market/posts/mine')),
  createPost: (formData) => data(api.post('/market/posts', formData)),
  updatePost: (id, formData) => data(api.patch(`/market/posts/${id}`, formData)),
  deletePost: (id) => data(api.delete(`/market/posts/${id}`)),
  votePost: (id, value) => data(api.post(`/market/posts/${id}/vote`, { value })),

  // Bookmarks: pass true/false to set the state, or leave it out to toggle.
  listBookmarks: () => data(api.get('/market/bookmarks')),
  setBookmark: (targetType, id, bookmarked) => data(api.post(
    ({ stay: `/market/bookmarks/stays/${id}`, home: `/market/bookmarks/homes/${id}`, land: `/market/bookmarks/land/${id}`, parking: `/market/bookmarks/parking/${id}` })[targetType] || `/market/bookmarks/${id}`,
    bookmarked === undefined ? {} : { bookmarked },
  )),

  // Homes for rent (published vacant units) and land for lease, from the public listing APIs.
  searchHomes: (filters = {}) => data(api.get(`/homes${query(filters)}`)),
  getHome: (id) => data(api.get(`/homes/${encodeURIComponent(id)}`)),
  searchLand: (filters = {}) => data(api.get(`/listings${query(filters)}`)),
  getLand: (id) => data(api.get(`/listings/${encodeURIComponent(id)}`)),

  // Parking spaces for rent (monthly)
  searchParking: (filters = {}) => data(api.get(`/market/parking${query(filters)}`)),
  getParking: (id) => data(api.get(`/market/parking/${id}`)),
  listMyParking: () => data(api.get('/market/parking/mine')),
  listMyBuildings: () => data(api.get('/market/parking/buildings')),
  createParking: (formData) => data(api.post('/market/parking', formData)),
  updateParking: (id, formData) => data(api.patch(`/market/parking/${id}`, formData)),
  archiveParking: (id) => data(api.delete(`/market/parking/${id}`)),

  // Quick Stays
  searchStays: (filters = {}) => data(api.get(`/market/stays${query(filters)}`)),
  getStay: (id) => data(api.get(`/market/stays/${id}`)),
  listMyStays: () => data(api.get('/market/stays/mine')),
  createStay: (formData) => data(api.post('/market/stays', formData)),
  updateStay: (id, formData) => data(api.patch(`/market/stays/${id}`, formData)),
  archiveStay: (id) => data(api.delete(`/market/stays/${id}`)),

  // Booking requests
  requestBooking: (stayId, booking) => data(api.post(`/market/stays/${stayId}/bookings`, booking)),
  listMyBookings: () => data(api.get('/market/bookings/mine')),
  listIncomingBookings: (params = {}) => data(api.get(`/market/bookings/incoming${query(params)}`)),
  respondToBooking: (id, status) => data(api.patch(`/market/bookings/${id}`, { status })),
  cancelBooking: (id) => data(api.patch(`/market/bookings/${id}/cancel`)),

  // Inquiry chat
  listChats: () => data(api.get('/market/chats')),
  startChat: (body) => data(api.post('/market/chats', body)),
  getMessages: (id, after) => data(api.get(`/market/chats/${id}/messages${query({ after })}`)),
  sendMessage: (id, { text, image }) => {
    if (!image) return data(api.post(`/market/chats/${id}/messages`, { text }));
    const form = new FormData();
    if (text) form.append('text', text);
    form.append('image', image);
    return data(api.post(`/market/chats/${id}/messages`, form));
  },
  markRead: (id) => data(api.post(`/market/chats/${id}/read`)),
  getAutoReply: () => data(api.get('/market/auto-reply')),

  // Philippine cities and municipalities (PSGC) for the location picker.
  searchLocations: (q) => data(api.get(`/market/locations${query({ q })}`)),
  saveAutoReply: (settings) => data(api.put('/market/auto-reply', settings)),
};
