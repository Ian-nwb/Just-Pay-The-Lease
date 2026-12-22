import express from 'express';
import multer from 'multer';
import { requireAuth } from '../../shared/middleware/auth.middleware.js';
import { authLimiter } from '../../shared/middleware/rateLimiter.middleware.js';
import * as verification from './verification.service.js';

const router = express.Router();

const MAX_MB = 8;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 1024 * 1024, files: 3 } })
  .fields([{ name: 'idFront', maxCount: 1 }, { name: 'idBack', maxCount: 1 }, { name: 'selfie', maxCount: 1 }]);

const photos = (req, res, next) => upload(req, res, (error) => {
  if (!error) return next();
  const message = error.code === 'LIMIT_FILE_SIZE' ? `Each photo must be ${MAX_MB} MB or smaller.` : 'The photos could not be read.';
  return res.status(400).json({ success: false, message });
});

const send = (fn, status = 200) => async (req, res) => {
  try {
    res.status(status).json({ success: true, data: await fn(req) });
  } catch (error) {
    if (!error.statusCode) console.error('Identity verification failed:', error);
    res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : 'Something went wrong. Please try again.' });
  }
};

const userId = (req) => req.user._id || req.user.id;

/**
 * @swagger
 * /api/verification/me:
 *   get:
 *     summary: The signed-in host's ID check status
 *     tags: [Verification]
 *     security:
 *       - bearerAuth: []
 */
router.get('/me', requireAuth, send((req) => verification.getMine(userId(req))));

/**
 * @swagger
 * /api/verification:
 *   post:
 *     summary: Send a government ID photo and a selfie holding it, for review (multipart idType, legalName, consent, idFront, idBack, selfie)
 *     tags: [Verification]
 *     security:
 *       - bearerAuth: []
 */
router.post('/', requireAuth, authLimiter, photos, send((req) => verification.submit(userId(req), req.body, req.files), 201));

export default router;
