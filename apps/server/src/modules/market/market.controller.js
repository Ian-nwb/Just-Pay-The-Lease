import * as posts from './posts.service.js';
import * as stays from './stays.service.js';
import * as chat from './chat.service.js';
import * as parking from './parking.service.js';
import { searchLocations } from './locations.service.js';

/** Wraps a service call: { success, data } on success, { success: false, message } on error. */
const run = (fn, status = 200) => async (req, res) => {
  try {
    return res.status(status).json({ success: true, data: await fn(req) });
  } catch (error) {
    const known = error?.statusCode || (['ValidationError', 'CastError'].includes(error?.name) ? 400 : null);
    if (!known) console.error('[market]', error);
    return res.status(known || 500).json({ success: false, message: known ? error.message : 'Something went wrong. Please try again.' });
  }
};

// Feed posts
export const listPosts = run((req) => posts.listFeed(req.user, req.query));
export const getPost = run((req) => posts.getPost(req.user, req.params.id));
export const recordActivity = run((req) => posts.recordActivity(req.user, req.body));
export const listMyPosts = run((req) => posts.listMyPosts(req.user));
export const createPost = run((req) => posts.createPost(req.user, req.body, req.files || []), 201);
export const updatePost = run((req) => posts.updatePost(req.user, req.params.id, req.body, req.files || []));
export const deletePost = run((req) => posts.archivePost(req.user, req.params.id));
export const votePost = run((req) => posts.votePost(req.user, req.params.id, req.body?.value));

// Bookmarks
export const listBookmarks = run((req) => posts.listBookmarks(req.user));
export const togglePostBookmark = run((req) => posts.setBookmark(req.user, 'post', req.params.postId, posts.parseDesiredBookmark(req.body)));
export const toggleStayBookmark = run((req) => posts.setBookmark(req.user, 'stay', req.params.stayId, posts.parseDesiredBookmark(req.body)));
export const toggleHomeBookmark = run((req) => posts.setBookmark(req.user, 'home', req.params.homeId, posts.parseDesiredBookmark(req.body)));
export const toggleParkingBookmark = run((req) => posts.setBookmark(req.user, 'parking', req.params.parkingId, posts.parseDesiredBookmark(req.body)));
export const toggleLandBookmark = run((req) => posts.setBookmark(req.user, 'land', req.params.landId, posts.parseDesiredBookmark(req.body)));

// Quick Stays and bookings
export const searchStays = run((req) => stays.searchStays(req.user, req.query));
export const getStay = run((req) => stays.getStay(req.user, req.params.id));
export const listMyStays = run((req) => stays.listMyStays(req.user));
export const createStay = run((req) => stays.createStay(req.user, req.body, req.files || []), 201);
export const updateStay = run((req) => stays.updateStay(req.user, req.params.id, req.body, req.files || []));
export const archiveStay = run((req) => stays.archiveStay(req.user, req.params.id));
export const requestBooking = run((req) => stays.requestBooking(req.user, req.params.id, req.body), 201);
export const listMyBookings = run((req) => stays.listMyBookings(req.user));
export const listIncomingBookings = run((req) => stays.listIncomingBookings(req.user, req.query));
export const respondToBooking = run((req) => stays.respondToBooking(req.user, req.params.id, req.body?.status));
export const cancelBooking = run((req) => stays.cancelBooking(req.user, req.params.id));

// Inquiry chat
export const listChats = run((req) => chat.listConversations(req.user));
export const startChat = run((req) => chat.startConversation(req.user, req.body), 201);
export const getMessages = run((req) => chat.getMessages(req.user, req.params.id, req.query));
export const sendMessage = run((req) => chat.sendMessage(req.user, req.params.id, req.body, req.file), 201);
export const markRead = run((req) => chat.markRead(req.user, req.params.id));
export const getAutoReply = run((req) => chat.getAutoReply(req.user));
export const saveAutoReply = run((req) => chat.saveAutoReply(req.user, req.body));

// Location picker (PSGC cities and municipalities)
export const listLocations = run((req) => searchLocations(req.query));

// Parking spaces for rent (monthly)
export const searchParking = run((req) => parking.searchParking(req.user, req.query));
export const getParking = run((req) => parking.getParking(req.user, req.params.id));
export const listMyParking = run((req) => parking.listMyParking(req.user));
export const listMyBuildings = run((req) => parking.listMyBuildings(req.user));
export const createParking = run((req) => parking.createParking(req.user, req.body, req.files || []), 201);
export const updateParking = run((req) => parking.updateParking(req.user, req.params.id, req.body, req.files || []));
export const archiveParking = run((req) => parking.archiveParking(req.user, req.params.id));
