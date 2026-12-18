import { Router } from 'express';
import { inquiryLimiter } from '../../shared/middleware/rateLimiter.middleware.js';
import { handlePublic } from '../landlord/land/landInput.js';
import * as listings from './listings.service.js';

/* Public: land that owners chose to advertise. No sign-in. */
const router = Router();
router.get('/', handlePublic((req) => listings.searchListings(req.query)));
router.get('/:id', handlePublic((req) => listings.getListing(req.params.id)));
router.post('/:id/inquiries', inquiryLimiter, handlePublic((req) => listings.sendInquiry(req.params.id, req.body), 201));

export default router;
