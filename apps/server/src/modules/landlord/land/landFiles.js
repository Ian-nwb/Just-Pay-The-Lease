import crypto from 'node:crypto';
import { getPrivatePaymentAssetUrl, uploadPaymentAssetToCloudinary } from '../../../shared/config/cloudinary.js';
import { isReceiptFile } from '../../../shared/utils/receiptFile.js';
import { LandError } from './landInput.js';

/* Private files (receipts, titles, contracts). They are only ever sent through our own routes. */

export async function storeFile(file, folder, label) {
  if (!isReceiptFile(file)) throw new LandError(`The ${label} must be a PNG, JPG, WebP or PDF file.`);
  const stored = await uploadPaymentAssetToCloudinary(file.buffer, file.originalname, { privateAsset: true, folder }).catch((error) => {
    console.error(`Land ${label} upload failed:`, error.message);
    throw new LandError(`The ${label} could not be uploaded. Please try again later.`, 502);
  });
  return {
    publicId: stored.public_id,
    format: stored.format || file.originalname.split('.').pop().toLowerCase(),
    resourceType: stored.resource_type || 'image',
    name: file.originalname.slice(0, 200),
    size: file.buffer.length,
    sha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
  };
}

export async function readFile({ publicId, format, resourceType }) {
  const url = await getPrivatePaymentAssetUrl(publicId, format, resourceType);
  const response = url && await fetch(url);
  if (!response?.ok) throw new LandError('The file could not be loaded.', 502);
  return Buffer.from(await response.arrayBuffer());
}

export function sendFile(res, bytes, format, name) {
  res.type(format === 'pdf' ? 'application/pdf' : `image/${format === 'jpg' ? 'jpeg' : format}`);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.send(bytes);
}
