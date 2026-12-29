import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../../shared/middleware/auth.middleware.js';
import { forgetPhone, registerPhone } from '../../shared/services/phonePush.service.js';
import { saveSubscription } from '../../shared/services/pushNotification.service.js';
import { notifyLive, streamLive } from '../../shared/services/liveEvents.js';
import Notification from '../../shared/models/notification.model.js';

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Notifications
 *   description: In-app notification management and Web Push subscription
 */

/**
 * @swagger
 * /api/notifications/vapid-key:
 *   get:
 *     summary: Get the VAPID public key for Web Push subscription
 *     tags: [Notifications]
 *     responses:
 *       200:
 *         description: VAPID public key
 */
router.get('/vapid-key', (req, res) => {
  const key = process.env.VAPID_PUBLIC_KEY;
  if (!key) {
    return res.status(500).json({ success: false, message: 'VAPID public key not configured' });
  }
  return res.status(200).json({ success: true, publicKey: key });
});

// Unified SSE live event stream for any signed-in user (notifications, compliance reminders,
// workspace messages, Market chat, tickets, payments, bookings). Replaces 3-second DB polling.
router.get('/stream', requireAuth, streamLive);

/**
 * @swagger
 * /api/notifications/subscribe:
 *   post:
 *     summary: Save a Web Push subscription for the authenticated user
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [subscription]
 *             properties:
 *               subscription: { type: object }
 *     responses:
 *       200:
 *         description: Subscription saved
 */
router.post('/subscribe', requireAuth, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { subscription } = req.body;
    if (!subscription) {
      return res.status(400).json({ success: false, message: 'Subscription payload is required' });
    }
    await saveSubscription(userId, subscription);
    return res.status(200).json({ success: true, message: 'Subscription saved' });
  } catch (err) {
    console.error('Push subscribe error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * @swagger
 * /api/notifications/devices:
 *   post:
 *     summary: Send this account's alerts to a phone running the JPTL app
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [fid, platform]
 *             properties:
 *               fid: { type: string, description: Firebase installation ID }
 *               platform: { type: string, enum: [ios, android] }
 *     responses:
 *       200:
 *         description: Phone registered
 */
router.post('/devices', requireAuth, async (req, res) => {
  try {
    await registerPhone(req.user._id || req.user.id, req.body, req.user.iat);
    return res.status(200).json({ success: true });
  } catch (err) {
    if (!err.statusCode) console.error('Phone registration error:', err.message);
    return res.status(err.statusCode || 500).json({ success: false, message: err.statusCode ? err.message : 'Could not turn on alerts. Try again.' });
  }
});

// Signing out stops the alerts on that phone.
router.post('/devices/remove', requireAuth, async (req, res) => {
  try {
    await forgetPhone(req.user._id || req.user.id, req.body?.fid);
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('Phone removal error:', err.message);
    return res.status(500).json({ success: false, message: 'Could not turn off alerts. Try again.' });
  }
});

/**
 * @swagger
 * /api/notifications:
 *   get:
 *     summary: Get all notifications for the authenticated user
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: unread
 *         schema:
 *           type: boolean
 *         description: Filter by unread only
 *     responses:
 *       200:
 *         description: List of notifications
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const filter = { user: userId };
    if (req.query.unread === 'true') filter.read = false;

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return res.status(200).json({
      success: true,
      data: notifications,
      unreadCount: await Notification.countDocuments({ user: userId, read: false }),
    });
  } catch (err) {
    console.error('Get notifications error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * @swagger
 * /api/notifications/{id}/read:
 *   patch:
 *     summary: Mark a single notification as read
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Notification marked as read
 */
router.patch('/:id/read', requireAuth, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: userId },
      { read: true },
      { returnDocument: 'after' }
    );
    if (!notif) return res.status(404).json({ success: false, message: 'Notification not found' });
    notifyLive([userId], { kind: 'notification_read', id: String(notif._id) });
    return res.status(200).json({ success: true, notification: notif });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * @swagger
 * /api/notifications/read-all:
 *   patch:
 *     summary: Mark all notifications as read for the authenticated user
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All notifications marked as read
 */
router.patch('/read-all', requireAuth, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const result = await Notification.updateMany(
      { user: userId, read: false },
      { read: true }
    );
    notifyLive([userId], { kind: 'notification_read' });
    return res.status(200).json({ success: true, modifiedCount: result.modifiedCount });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * @swagger
 * /api/notifications/clear-all:
 *   delete:
 *     summary: Delete all notifications for the authenticated user
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All notifications cleared
 */
router.delete('/clear-all', requireAuth, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const result = await Notification.deleteMany({ user: userId });
    notifyLive([userId], { kind: 'notification_read' });
    return res.status(200).json({ success: true, deletedCount: result.deletedCount });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Clears one notification. Only the person it belongs to can clear it.
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid notification.' });
    const userId = req.user._id || req.user.id;
    const result = await Notification.deleteOne({ _id: req.params.id, user: userId });
    if (!result.deletedCount) return res.status(404).json({ success: false, message: 'Notification not found.' });
    notifyLive([userId], { kind: 'notification_read', id: String(req.params.id) });
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
