import { Router } from 'express';
import { requireAuth, requireRole } from '../../../shared/middleware/auth.middleware.js';
import { handle } from '../land/landInput.js';
import { getListings } from './listings.service.js';

const router = Router();
router.get('/', requireAuth, requireRole('landlord'), handle((owner) => getListings(owner)));

export default router;
