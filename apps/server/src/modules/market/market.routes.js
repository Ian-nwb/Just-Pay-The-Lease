import { Router } from 'express';
import multer from 'multer';
import { requireAuth, optionalAuth, requireRole, requireVerifiedEmail } from '../../shared/middleware/auth.middleware.js';
import { strictActionLimiter } from '../../shared/middleware/rateLimiter.middleware.js';
import { MEMBER_ROLES, BOOKER_ROLES, MAX_IMAGE_BYTES, IMAGE_MIME_TYPES, MarketError, isHost, canUseChat, marketHostId } from './market.shared.js';
import { MAX_POST_PHOTOS } from './posts.service.js';
import { MAX_STAY_PHOTOS } from './stays.service.js';
import { MAX_PARKING_PHOTOS } from './parking.service.js';
import * as c from './market.controller.js';
import { requireVerifiedHostFor } from '../verification/verification.service.js';

/**
 * JPTL Market: public feed and Quick Stays, plus member actions.
 * Public GETs use optionalAuth so signed-in callers get their vote/bookmark state.
 * See docs/modules/market.md.
 */
const router = Router();

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_STAY_PHOTOS },
  fileFilter: (_req, file, cb) => {
    if (!IMAGE_MIME_TYPES.includes(file.mimetype)) return cb(new MarketError('Photos must be JPG, PNG, WebP or GIF images.', 400));
    return cb(null, true);
  },
});

function uploadErrorResponse(error, res) {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ success: false, message: 'Each photo can be up to 10 MB.' });
    if (['LIMIT_FILE_COUNT', 'LIMIT_UNEXPECTED_FILE'].includes(error.code)) {
      return res.status(400).json({ success: false, message: 'Too many photos, or a photo was sent in the wrong field.' });
    }
    return res.status(400).json({ success: false, message: error.message });
  }
  return res.status(error.statusCode || 400).json({ success: false, message: error.message || 'Upload failed.' });
}

const acceptPhotos = (field, max) => (req, res, next) =>
  photoUpload.array(field, max)(req, res, (error) => (error ? uploadErrorResponse(error, res) : next()));
const acceptPhoto = (field) => (req, res, next) =>
  photoUpload.single(field)(req, res, (error) => (error ? uploadErrorResponse(error, res) : next()));

const allow = (check, message) => (req, res, next) => (check(req.user) ? next() : res.status(403).json({ success: false, message }));

const member = [requireAuth, requireRole(...MEMBER_ROLES)];
// Hosts, and property managers acting for their landlord.
const host = [requireAuth, allow(isHost, 'Only hosts and their property managers can manage Market listings.'), requireVerifiedHostFor(marketHostId)];
// The inquiry inbox: members' own threads, or a host's threads (also open to their property managers).
const inbox = [requireAuth, allow(canUseChat, 'Market chat is for tenants, hosts and property managers.')];
const booker = [requireAuth, requireRole(...BOOKER_ROLES)];

// Feed posts (no comments by design: inquiries go through private chat)
router.get('/posts', optionalAuth, c.listPosts);
router.get('/posts/mine', ...host, c.listMyPosts);
router.get('/posts/:id', optionalAuth, c.getPost);
// Places a member searches, for their For you feed. Guests are ignored.
router.post('/activity', optionalAuth, c.recordActivity);
router.post('/posts', ...host, requireVerifiedEmail, strictActionLimiter, acceptPhotos('photos', MAX_POST_PHOTOS), c.createPost);
router.patch('/posts/:id', ...host, acceptPhotos('photos', MAX_POST_PHOTOS), c.updatePost);
router.delete('/posts/:id', ...host, c.deletePost);
router.post('/posts/:id/vote', ...member, c.votePost);

// Bookmarks: body { bookmarked: true | false } sets the state; an empty body toggles it.
router.get('/bookmarks', ...member, c.listBookmarks);
router.post('/bookmarks/stays/:stayId', ...member, c.toggleStayBookmark);
router.post('/bookmarks/homes/:homeId', ...member, c.toggleHomeBookmark);
router.post('/bookmarks/land/:landId', ...member, c.toggleLandBookmark);
router.post('/bookmarks/parking/:parkingId', ...member, c.toggleParkingBookmark);
router.post('/bookmarks/:postId', ...member, c.togglePostBookmark);

// Quick Stays
router.get('/stays', optionalAuth, c.searchStays);
router.get('/stays/mine', ...host, c.listMyStays);
router.get('/stays/:id', optionalAuth, c.getStay);
router.post('/stays', ...host, requireVerifiedEmail, strictActionLimiter, acceptPhotos('photos', MAX_STAY_PHOTOS), c.createStay);
router.patch('/stays/:id', ...host, acceptPhotos('photos', MAX_STAY_PHOTOS), c.updateStay);
router.delete('/stays/:id', ...host, c.archiveStay);
// Any signed-in account reaches the service, which answers non-tenants with a 403 that explains why.
router.post('/stays/:id/bookings', requireAuth, requireVerifiedEmail, strictActionLimiter, c.requestBooking);

// Parking spaces for rent (monthly): hosts list slots from their buildings
router.get('/parking', optionalAuth, c.searchParking);
router.get('/parking/mine', ...host, c.listMyParking);
router.get('/parking/buildings', ...host, c.listMyBuildings);
router.get('/parking/:id', optionalAuth, c.getParking);
router.post('/parking', ...host, requireVerifiedEmail, strictActionLimiter, acceptPhotos('photos', MAX_PARKING_PHOTOS), c.createParking);
router.patch('/parking/:id', ...host, acceptPhotos('photos', MAX_PARKING_PHOTOS), c.updateParking);
router.delete('/parking/:id', ...host, c.archiveParking);

// Booking requests
router.get('/bookings/mine', ...booker, c.listMyBookings);
router.get('/bookings/incoming', ...host, c.listIncomingBookings);
router.patch('/bookings/:id/cancel', ...booker, c.cancelBooking);
router.patch('/bookings/:id', ...host, c.respondToBooking);

// Direct inquiry chat (text for everyone, photos for hosts; no calls)
router.get('/chats', ...inbox, c.listChats);
router.post('/chats', ...member, requireVerifiedEmail, c.startChat);
router.get('/chats/:id/messages', ...inbox, c.getMessages);
router.post('/chats/:id/messages', ...inbox, requireVerifiedEmail, acceptPhoto('image'), c.sendMessage);
router.post('/chats/:id/read', ...inbox, c.markRead);

// Location suggestions for the listing composers (Philippine cities and municipalities)
router.get('/locations', c.listLocations);

// Host auto-reply
router.get('/auto-reply', ...host, c.getAutoReply);
router.put('/auto-reply', ...host, c.saveAutoReply);

export default router;
