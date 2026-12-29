import jwt from 'jsonwebtoken';
import User, { rolesOf } from '../models/user.model.js';

async function requireAuth(req, res, next) {
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;

  // Prioritize per-tab Bearer token from header over global browser cookie or URL query token
  const token = bearerToken || req.cookies?.token || req.query?.token;

  if (!token) {
    return res.status(401).json({ success: false, message: 'No token provided' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }

  try {
    const accountId = decoded.id || decoded._id;
    const account = await User.findById(accountId).select('status role roles emailVerified landlord staffType propertyAssignments +passwordChangedAt').lean();
    if (!account || account.status !== 'active') {
      return res.status(401).json({ success: false, message: 'Authentication failed.' });
    }
    // Mobile logins last for weeks, so a password change has to end the older ones.
    if (decoded.client === 'mobile' && account.passwordChangedAt && decoded.iat < Math.floor(account.passwordChangedAt.getTime() / 1000)) {
      return res.status(401).json({ success: false, message: 'Your password was changed. Please sign in again.' });
    }
    // The token names the active role (an account can be renter, resident, host and company).
    // It must still be one the account holds; otherwise fall back to its main role. Staff scope
    // comes from the database so deactivation and role changes apply to issued tokens too.
    decoded.roles = rolesOf(account);
    decoded.role = decoded.roles.includes(decoded.role) ? decoded.role : account.role;
    decoded.emailVerified = account.emailVerified !== false;
    if (account.role === 'staff') {
      if (!account.landlord) return res.status(401).json({ success: false, message: 'Staff account has no active landlord assignment.' });
      decoded.landlord = account.landlord.toString();
      decoded.staffType = account.staffType || 'property_manager';
      decoded.propertyAssignments = (account.propertyAssignments || []).map(String);
    }
  } catch (error) {
    return next(error);
  }
  req.user = decoded;
  return next();
}

/**
 * For public routes that personalise their response when the caller is signed in
 * (e.g. the Market feed). A missing, invalid or expired token, or an inactive
 * account, continues as a guest instead of failing with 401.
 */
async function optionalAuth(req, res, next) {
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;
  const token = bearerToken || req.cookies?.token;
  if (!token || !process.env.JWT_SECRET) return next();

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return next();
  }

  try {
    const account = await User.findById(decoded.id || decoded._id).select('status role roles emailVerified landlord staffType').lean();
    if (account?.status === 'active') {
      decoded.roles = rolesOf(account);
      decoded.role = decoded.roles.includes(decoded.role) ? decoded.role : account.role;
      decoded.emailVerified = account.emailVerified !== false;
      if (account.role === 'staff') {
        decoded.landlord = account.landlord ? account.landlord.toString() : null;
        decoded.staffType = account.staffType || 'property_manager';
      }
      req.user = decoded;
    }
  } catch (error) {
    return next(error);
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    return next();
  };
}

function requireStaffType(...allowedTypes) {
  return (req, res, next) => {
    if (req.user?.role !== 'staff' || !allowedTypes.includes(req.user.staffType || 'property_manager')) {
      return res.status(403).json({ success: false, message: 'This staff account does not have permission to access this feature.' });
    }
    return next();
  };
}

/**
 * Self-registered accounts need a confirmed email before messaging, booking, posting, or publishing.
 * EMAIL_VERIFICATION=off disables the check; in automated tests it is off unless EMAIL_VERIFICATION=required.
 */
function emailVerificationRequired() {
  const setting = String(process.env.EMAIL_VERIFICATION || '').toLowerCase();
  if (setting === 'off') return false;
  if (setting === 'required') return true;
  return process.env.NODE_ENV !== 'test';
}

const UNVERIFIED_EMAIL_MESSAGE = 'Please verify your email address before doing that. Check your inbox or resend the verification email.';

function requireVerifiedEmail(req, res, next) {
  if (!emailVerificationRequired()) return next();
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }
  if (req.user.emailVerified === false) {
    return res.status(403).json({ success: false, code: 'EMAIL_NOT_VERIFIED', message: UNVERIFIED_EMAIL_MESSAGE });
  }
  return next();
}

async function assertVerifiedEmail(userId) {
  if (!emailVerificationRequired()) return;
  const user = userId ? await User.findById(userId).select('emailVerified').lean() : null;
  if (user && user.emailVerified === false) {
    const err = new Error(UNVERIFIED_EMAIL_MESSAGE);
    err.statusCode = 403;
    err.code = 'EMAIL_NOT_VERIFIED';
    throw err;
  }
}

export { requireAuth, optionalAuth, requireRole, requireStaffType, emailVerificationRequired, requireVerifiedEmail, assertVerifiedEmail };
