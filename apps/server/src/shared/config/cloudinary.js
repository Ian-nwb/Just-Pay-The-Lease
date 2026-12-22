import { v2 as cloudinary } from 'cloudinary';

/**
 * Configure and return Cloudinary instance if credentials are set in environment
 */
export function getCloudinaryClient() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (cloudName && apiKey && apiSecret) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    return cloudinary;
  }
  return null;
}

/**
 * Upload a resident's document (may be a government ID) to Cloudinary, or return a simulated URL
 * if credentials are not set. Private: the file opens only through the API (fetchCloudinaryFile).
 */
export async function uploadDocumentToCloudinary(fileBuffer, originalName = 'document.pdf', folder = 'jptl_compliance_vault') {
  const client = getCloudinaryClient();

  if (!client) {
    // Graceful fallback for development / test environments without Cloudinary
    const cleanName = originalName.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const timestamp = Date.now();
    return {
      secure_url: `https://res.cloudinary.com/demo/image/upload/v${timestamp}/jptl_vault/${cleanName}`,
      public_id: `jptl_vault/${cleanName}_${timestamp}`,
      bytes: fileBuffer ? fileBuffer.length : 1450000,
      format: originalName.split('.').pop() || 'pdf',
      isSimulated: true,
    };
  }

  return new Promise((resolve, reject) => {
    const uploadStream = client.uploader.upload_stream(
      {
        folder,
        resource_type: 'auto',
        type: 'authenticated',
        public_id: `${Date.now()}_${originalName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_.-]/g, '_')}`,
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    uploadStream.end(fileBuffer);
  });
}

/**
 * Upload a maintenance ticket photo buffer to Cloudinary.
 * Falls back to a demo URL when credentials are missing (dev / CI).
 */
export async function uploadTicketPhotoToCloudinary(fileBuffer, originalName = 'photo.jpg') {
  const client = getCloudinaryClient();
  const folder = 'jptl_maintenance_photos';

  if (!client) {
    const cleanName = originalName.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const ts = Date.now();
    return {
      secure_url: `https://res.cloudinary.com/demo/image/upload/v${ts}/${folder}/${cleanName}`,
      public_id: `${folder}/${cleanName}_${ts}`,
      bytes: fileBuffer ? fileBuffer.length : 0,
      format: originalName.split('.').pop() || 'jpg',
      isSimulated: true,
    };
  }

  return new Promise((resolve, reject) => {
    const uploadStream = client.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        public_id: `${Date.now()}_${originalName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_.-]/g, '_')}`,
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    uploadStream.end(fileBuffer);
  });
}

/**
 * Upload a user avatar photo buffer to Cloudinary with face-centering and optimization.
 */
export async function uploadAvatarToCloudinary(fileBuffer, originalName = 'avatar.jpg', userId = '') {
  const client = getCloudinaryClient();
  const folder = 'jptl_avatars';

  if (!client) {
    const cleanName = originalName.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const ts = Date.now();
    return {
      secure_url: `https://res.cloudinary.com/demo/image/upload/v${ts}/${folder}/${cleanName}`,
      public_id: `${folder}/${cleanName}_${ts}`,
      bytes: fileBuffer ? fileBuffer.length : 0,
      format: originalName.split('.').pop() || 'jpg',
      isSimulated: true,
    };
  }

  return new Promise((resolve, reject) => {
    const uploadStream = client.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        public_id: `avatar_${userId || Date.now()}`,
        overwrite: true,
        transformation: [
          { width: 400, height: 400, crop: 'fill', gravity: 'face' },
          { quality: 'auto', fetch_format: 'auto' },
        ],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    uploadStream.end(fileBuffer);
  });
}

/**
 * Upload a Market photo (feed post, Quick Stay or inquiry chat image).
 * Listing photos are public; chat photos use authenticated delivery (privateAsset),
 * so read them through getPrivatePaymentAssetUrl. Large photos are capped at
 * 2000px on the long side. Falls back to a demo URL when credentials are missing (dev / CI).
 */
export async function uploadMarketImageToCloudinary(fileBuffer, originalName = 'photo.jpg', { folder = 'jptl_market', privateAsset = false } = {}) {
  const client = getCloudinaryClient();
  const safeName = String(originalName || 'photo').replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_.-]/g, '_') || 'photo';
  const extension = String(originalName || '').split('.').pop()?.toLowerCase() || 'jpg';

  if (!client) {
    const ts = Date.now();
    return {
      secure_url: `https://res.cloudinary.com/demo/image/upload/v${ts}/${folder}/${safeName}.${extension}`,
      public_id: `${folder}/${safeName}_${ts}`,
      bytes: fileBuffer ? fileBuffer.length : 0,
      format: extension,
      width: null,
      height: null,
      isSimulated: true,
    };
  }

  return new Promise((resolve, reject) => {
    client.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        type: privateAsset ? 'authenticated' : 'upload',
        public_id: `${Date.now()}_${safeName}`,
        overwrite: false,
        transformation: [{ width: 2000, height: 2000, crop: 'limit' }],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    ).end(fileBuffer);
  });
}

/** Upload payment assets; tenant evidence uses authenticated Cloudinary delivery. */
export async function uploadPaymentAssetToCloudinary(fileBuffer, originalName, { privateAsset = false, folder = 'jptl_payment_assets' } = {}) {
  const client = getCloudinaryClient();
  const safeName = String(originalName || 'payment-file').replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_.-]/g, '_');
  const extension = String(originalName || '').split('.').pop()?.toLowerCase() || '';
  if (!client) {
    throw new Error('Payment file storage is not configured. Configure Cloudinary before accepting QR images or payment receipts.');
  }
  return new Promise((resolve, reject) => {
    client.uploader.upload_stream({
      folder,
      resource_type: 'auto',
      type: privateAsset ? 'authenticated' : 'upload',
      public_id: `${Date.now()}_${safeName}`,
      overwrite: false,
    }, (error, result) => {
      if (error) return reject(error);
      resolve(result);
    }).end(fileBuffer);
  });
}

/** Public listing photo. Re-encoded on upload, which also drops camera data such as GPS position. */
export async function uploadListingPhotoToCloudinary(fileBuffer, folder = 'jptl_land_listings') {
  const client = getCloudinaryClient();
  if (!client) throw new Error('Photo storage is not configured. Set the Cloudinary keys first.');
  return new Promise((resolve, reject) => {
    client.uploader.upload_stream(
      { folder, resource_type: 'image', format: 'jpg', transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }] },
      (error, result) => (error ? reject(error) : resolve(result)),
    ).end(fileBuffer);
  });
}

/** Best effort: a photo left in storage is not worth failing the owner's action for. */
export async function deleteListingPhotos(publicIds) {
  const client = getCloudinaryClient();
  if (!client) return;
  await Promise.all(publicIds.map((id) => client.uploader.destroy(id).catch((error) => console.error('Listing photo not deleted:', error.message))));
}

/** Best effort removal of a private file. */
export async function deletePrivateAsset(publicId, resourceType = 'image') {
  const client = getCloudinaryClient();
  if (!client || !publicId) return;
  await client.uploader.destroy(publicId, { type: 'authenticated', resource_type: resourceType }).catch((error) => console.error('Private file not deleted:', error.message));
}

export async function getPrivatePaymentAssetUrl(publicId, format, resourceType = 'image') {
  const client = getCloudinaryClient();
  if (!client) return null;
  const downloadUrl = client.utils.private_download_url(publicId, format, {
    resource_type: resourceType,
    type: 'authenticated',
  });
  return downloadUrl;
}

export { cloudinary };

/**
 * Download a stored Cloudinary file by its delivery URL. The resource type
 * (image | raw | video) and delivery type (upload | authenticated | private)
 * come from the URL itself: "auto" uploads store PDFs as image assets, so the
 * type can't be guessed from the file extension. Falls back to the other
 * resource type if the first attempt fails.
 * Returns { stream, mimeType } or null.
 */
export async function fetchCloudinaryFile(fileUrl) {
  const client = getCloudinaryClient();
  if (!client || !fileUrl || !fileUrl.includes('res.cloudinary.com')) return null;
  const match = fileUrl.match(/\/(image|raw|video)\/(upload|authenticated|private)\/(?:s--[^/]+--\/)?(?:v\d+\/)?(.+?)(?:\.([a-zA-Z0-9]+))?(?:\?.*)?$/);
  if (!match) return null;
  const [, resourceType, deliveryType, publicId, format = ''] = match;
  const attempts = [resourceType, ...['image', 'raw'].filter((t) => t !== resourceType)];
  for (const type of attempts) {
    const url = client.utils.private_download_url(publicId, format, { resource_type: type, type: deliveryType });
    const response = await fetch(url);
    if (response.ok) {
      const fallbackMime = format.toLowerCase() === 'pdf' ? 'application/pdf' : `image/${format || 'jpeg'}`;
      return { stream: response.body, mimeType: response.headers.get('content-type') || fallbackMime };
    }
  }
  return null;
}
