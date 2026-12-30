import { Router } from 'express';
import { requireAuth, requireRole } from '../../../shared/middleware/auth.middleware.js';
import { SUGGESTED_QUESTIONS, askLandlordAssistant } from './assistant.service.js';

const router = Router();
router.use(requireAuth, requireRole('landlord'));

router.get('/suggestions', (_req, res) => {
  res.status(200).json({ success: true, data: SUGGESTED_QUESTIONS });
});

router.post('/ask', async (req, res, next) => {
  try {
    const landlordId = req.user._id || req.user.id;
    const data = await askLandlordAssistant(landlordId, req.body?.question);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
});

export default router;
