import multer from 'multer';
import mongoose from 'mongoose';
import { parseCalendarDate } from '../../../shared/utils/propertyDatePolicy.js';

export class LandError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function requireId(value, label) {
  if (typeof value === 'string' && mongoose.isObjectIdOrHexString(value)) return value;
  throw new LandError(`${label} not found.`, 404);
}

export function text(value, label, { required = false, max = 200 } = {}) {
  if (value != null && typeof value !== 'string') throw new LandError(`${label} must be text.`);
  const clean = (value || '').trim();
  if (required && !clean) throw new LandError(`${label} is required.`);
  if (clean.length > max) throw new LandError(`${label} must be ${max} characters or fewer.`);
  return clean;
}

export function number(value, label, { min = 0, max = 1e10, above, integer = false, fallback } = {}) {
  if ((value == null || value === '') && fallback !== undefined) return fallback;
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(parsed)) throw new LandError(`${label} must be a number.`);
  if (integer && !Number.isInteger(parsed)) throw new LandError(`${label} must be a whole number.`);
  if (above !== undefined && parsed <= above) throw new LandError(`${label} must be more than ${above}.`);
  if (parsed < min || parsed > max) throw new LandError(`${label} must be between ${min} and ${max.toLocaleString('en-US')}.`);
  return parsed;
}

export function choice(value, label, options, fallback) {
  const picked = value ?? fallback;
  if (!options.includes(picked)) throw new LandError(`Choose a valid ${label}.`);
  return picked;
}

export function date(value, label) {
  const parsed = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseCalendarDate(value) : null;
  if (!parsed || parsed < '1950-01-01' || parsed > '2150-01-01') throw new LandError(`Enter a valid ${label}.`);
  return parsed;
}

/** Route wrapper: runs fn(req) and answers with its result or a readable error. */
export const handlePublic = (fn, status = 200) => async (req, res) => {
  try {
    const data = await fn(req);
    if (res.headersSent) return undefined; // the handler sent a file
    return res.status(status).json({ success: true, data: data ?? null });
  } catch (err) {
    if (!err.statusCode) console.error('Land request failed:', err);
    return res.status(err.statusCode || 500).json({ success: false, message: err.statusCode ? err.message : 'Something went wrong. Please try again.' });
  }
};

/** The same for signed-in users: runs fn(userId, req). */
export const handle = (fn, status) => handlePublic((req) => fn(req.user._id || req.user.id, req), status);

/** Reads one uploaded file into memory, with a readable message when it is too big. */
export function singleUpload(field, maxMb) {
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxMb * 1024 * 1024, files: 1 } }).single(field);
  return (req, res, next) => upload(req, res, (error) => {
    if (!error) return next();
    return res.status(400).json({ success: false, message: error.code === 'LIMIT_FILE_SIZE' ? `The file must be ${maxMb} MB or smaller.` : 'The file could not be read.' });
  });
}
