import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/middleware/auth.middleware.js';
import { strictActionLimiter } from '../../shared/middleware/rateLimiter.middleware.js';
import { handle, singleUpload } from '../landlord/land/landInput.js';
import { propertyToday } from '../../shared/utils/propertyDatePolicy.js';
import * as business from './business.service.js';
import { addOwnLease, removeOwnLease, updateOwnLease } from './companyLeases.service.js';

/* The portal for companies that lease land. Each login sees only the companies it was given. */
const router = Router();
router.use(requireAuth, requireRole('business'));

router.get('/', handle((userId) => business.getPortal(userId)));
router.put('/companies/:id', strictActionLimiter, handle((userId, req) => business.updateOwnBusiness(userId, req.params.id, req.body, req.ip)));
router.post('/leases', strictActionLimiter, handle((userId, req) => addOwnLease(userId, req.body, propertyToday()), 201));
router.put('/leases/:id', handle((userId, req) => updateOwnLease(userId, req.params.id, req.body, propertyToday())));
router.delete('/leases/:id', handle((userId, req) => removeOwnLease(userId, req.params.id)));
router.post('/bills/:id/proofs', strictActionLimiter, singleUpload('receipt', 8), handle((userId, req) => business.submitBillProof(userId, req.params.id, req.body, req.file), 201));
router.get('/proofs/:id/receipt', handle((userId, req) => business.sendOwnReceipt(userId, req.params.id, req.res)));
router.get('/documents/:id/file', handle((userId, req) => business.sendOwnDocument(userId, req.params.id, req.res, req.query.signed === '1')));
router.post('/documents/:id/sign', strictActionLimiter, handle((userId, req) => business.signOwnDocument(userId, req.params.id, req.body, req.ip)));

export default router;
