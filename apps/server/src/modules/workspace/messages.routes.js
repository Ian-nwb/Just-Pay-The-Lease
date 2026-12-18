import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../../shared/middleware/auth.middleware.js';
import { chatLimiter } from '../../shared/middleware/rateLimiter.middleware.js';
import { streamLive } from '../../shared/services/liveEvents.js';
import * as inquiries from '../homes/homeInquiries.service.js';
import { handlePublic } from '../landlord/land/landInput.js';
import { listThreads, listContacts, createThread, getThread, sendMessage } from './messages.controller.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });
router.use(chatLimiter, requireAuth, requireRole('tenant', 'landlord', 'staff'));
router.get('/stream', streamLive);
router.get('/threads', listThreads);
router.get('/contacts', listContacts);
router.post('/threads', createThread);
router.get('/threads/:id', getThread);
router.post('/threads/:id/messages', upload.single('attachment'), sendMessage);

router.get('/inquiries', handlePublic((req) => inquiries.listInquiries(req.user)));
router.get('/inquiries/:id', handlePublic((req) => inquiries.getInquiry(req.user, req.params.id)));
router.post('/inquiries/:id/messages', handlePublic((req) => inquiries.replyToInquiry(req.user, req.params.id, req.body), 201));
router.patch('/inquiries/:id', handlePublic((req) => inquiries.setInquiryClosed(req.user, req.params.id, req.body)));
router.delete('/inquiries/:id', handlePublic((req) => inquiries.deleteInquiry(req.user, req.params.id)));
export default router;
