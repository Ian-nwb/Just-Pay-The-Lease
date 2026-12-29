import express from 'express';
import multer from 'multer';
import * as authController from './auth.controller.js';
import { requireAuth, optionalAuth } from '../../shared/middleware/auth.middleware.js';
import { authLimiter } from '../../shared/middleware/rateLimiter.middleware.js';

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 }, // 4MB maximum
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files (JPEG, PNG, WebP) are allowed'), false);
    }
    cb(null, true);
  },
});

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Authentication and authorization endpoints
 */

/**
 * @swagger
 * /api/auth/signup:
 *   post:
 *     summary: Landlord user registration
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [firstName, lastName, email, password]
 *             properties:
 *               firstName: { type: string }
 *               middleName: { type: string }
 *               lastName: { type: string }
 *               email: { type: string }
 *               phone: { type: string }
 *               password: { type: string }
 *     responses:
 *       201:
 *         description: Registered successfully
 *       400:
 *         description: Validation error
 */
router.post('/signup', authLimiter, authController.signupLandlord);

/**
 * @swagger
 * /api/auth/signup/tenant:
 *   post:
 *     summary: Self-service tenant registration (used by the Market sign-in modal)
 *     description: Creates a tenant account not linked to any landlord. Sign in with /api/auth/login afterwards.
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [firstName, lastName, email, password]
 *             properties:
 *               firstName: { type: string }
 *               lastName: { type: string }
 *               email: { type: string }
 *               phone: { type: string }
 *               password: { type: string }
 *     responses:
 *       201:
 *         description: Registered successfully
 *       409:
 *         description: Email already registered
 */
router.post('/signup/tenant', authLimiter, authController.signupTenant);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Log in with email and password
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string }
 *               password: { type: string }
 *     responses:
 *       200:
 *         description: Login successful with JWT token
 *       401:
 *         description: Invalid credentials
 */
router.post('/login', authLimiter, authController.login);

// Two-factor authentication (authenticator app)
router.post('/2fa/verify', authLimiter, authController.verifyTwoFactorLogin);
router.post('/superadmin/2fa/verify', authLimiter, authController.verifyTwoFactorLogin);
router.post('/2fa/resend', authLimiter, authController.resendTwoFactorCode);
router.post('/2fa/email/setup', requireAuth, authLimiter, authController.twoFactorEmailSetup);
router.post('/2fa/email/enable', requireAuth, authLimiter, authController.twoFactorEmailEnable);
router.post('/2fa/email/disable-code', requireAuth, authLimiter, authController.twoFactorEmailDisableCode);
router.get('/2fa', requireAuth, authController.twoFactorStatus);
router.post('/2fa/setup', requireAuth, authController.twoFactorSetup);
router.post('/2fa/enable', requireAuth, authLimiter, authController.twoFactorEnable);
router.post('/2fa/disable', requireAuth, authLimiter, authController.twoFactorDisable);

/**
 * @swagger
 * /api/auth/superadmin/login:
 *   post:
 *     summary: Superadmin login
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string }
 *               password: { type: string }
 *     responses:
 *       200:
 *         description: Superadmin authentication successful
 *       401:
 *         description: Unauthorized
 */
router.post('/superadmin/login', authLimiter, authController.loginSuperadmin);

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: Log out and terminate active session
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: Logged out successfully
 */
router.post('/logout', authController.logout);

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Get current authenticated user profile
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Current user data
 *       401:
 *         description: Unauthorized
 */
router.get('/me', requireAuth, authController.getMe);

// Multi-role accounts: switch the active role, or add hosting ("List your property") to this account.
router.post('/switch-role', requireAuth, authController.switchRole);
router.post('/start-hosting', requireAuth, authController.startHosting);
router.post('/stop-hosting', requireAuth, authController.stopHosting);

/**
 * @swagger
 * /api/auth/change-password:
 *   patch:
 *     summary: Change current user password
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string }
 *               newPassword: { type: string }
 *     responses:
 *       200:
 *         description: Password updated successfully
 *       400:
 *         description: Validation error
 */
router.patch('/change-password', requireAuth, authController.changePassword);

/**
 * @swagger
 * /api/auth/profile:
 *   patch:
 *     summary: Update current user profile
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               firstName: { type: string }
 *               middleName: { type: string }
 *               lastName: { type: string }
 *               phone: { type: string }
 *               currentPassword: { type: string }
 *               newPassword: { type: string }
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *       400:
 *         description: Validation error
 */
router.patch('/profile', requireAuth, authController.updateProfile);

/**
 * @swagger
 * /api/auth/avatar:
 *   post:
 *     summary: Upload and update user avatar (Max 4MB)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               avatar:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Avatar updated successfully
 *       400:
 *         description: Invalid file or exceeds 4MB
 *   delete:
 *     summary: Remove user avatar
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Avatar removed successfully
 */
router.post(
  '/avatar',
  requireAuth,
  (req, res, next) => {
    avatarUpload.single('avatar')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ success: false, message: 'Image size exceeds maximum limit of 4MB' });
        }
        return res.status(400).json({ success: false, message: err.message });
      } else if (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  },
  authController.uploadAvatar
);

router.delete('/avatar', requireAuth, authController.removeAvatar);

/**
 * @swagger
 * /api/auth/forgot-password:
 *   post:
 *     summary: Request a password reset email
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string }
 *     responses:
 *       200:
 *         description: Reset email sent (or silently ignored if not found)
 *       400:
 *         description: Validation error
 */
router.post('/forgot-password', authLimiter, authController.forgotPassword);

/**
 * @swagger
 * /api/auth/reset-password:
 *   post:
 *     summary: Reset password using a valid reset token
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, newPassword]
 *             properties:
 *               token: { type: string, description: Raw token received via email }
 *               newPassword: { type: string, minLength: 8 }
 *     responses:
 *       200:
 *         description: Password reset successfully
 *       400:
 *         description: Invalid or expired token
 */
router.post('/reset-password', authController.resetPassword);
router.post('/verify-email', optionalAuth, authLimiter, authController.verifyEmail);
router.post('/resend-verification', requireAuth, authLimiter, authController.resendVerification);

export default router;