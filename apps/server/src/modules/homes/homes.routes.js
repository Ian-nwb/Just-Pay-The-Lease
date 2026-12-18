import { Router } from 'express';
import { chatLimiter, inquiryLimiter } from '../../shared/middleware/rateLimiter.middleware.js';
import { handlePublic } from '../landlord/land/landInput.js';
import * as inquiries from './homeInquiries.service.js';
import * as homes from './homes.service.js';

/* Public: homes that landlords chose to advertise, and the renter's side of a conversation. No sign-in. */
const router = Router();
router.get('/', handlePublic((req) => homes.searchHomes(req.query)));
router.get('/inquiries/:key', chatLimiter, handlePublic((req) => inquiries.getRenterConversation(req.params.key)));
router.post('/inquiries/:key/messages', chatLimiter, handlePublic((req) => inquiries.sendAsRenter(req.params.key, req.body), 201));
router.get('/:id', handlePublic((req) => homes.getHome(req.params.id)));
router.post('/:id/inquiries', inquiryLimiter, handlePublic((req) => inquiries.sendHomeInquiry(req.params.id, req.body), 201));

export default router;
