import { deleteListingPhotos, uploadListingPhotoToCloudinary } from '../../../shared/config/cloudinary.js';
import { LISTING_TYPES, LandInquiry, LandLease, LandParcel, SALE_PRICE_BASES, TITLE_STATUSES } from '../../../shared/models/land.model.js';
import { isReceiptFile } from '../../../shared/utils/receiptFile.js';
import { LandError, choice, number, text } from './landInput.js';
import { asDate, audit, findOwned, todayAsDate } from './landShared.js';
import { assertVerifiedEmail } from '../../../shared/middleware/auth.middleware.js';
import { assertVerifiedHost } from '../../verification/verification.service.js';

export const MAX_PHOTOS = 8;

export const formatListing = ({ listing = {} }) => ({
  published: listing.published || false,
  blockedReason: listing.blockedReason || '',
  listingType: listing.listingType || 'rent',
  headline: listing.headline || '',
  description: listing.description || '',
  askingRate: listing.askingRate ?? null,
  salePrice: listing.salePrice ?? null,
  salePriceBasis: listing.salePriceBasis || 'total',
  negotiable: listing.negotiable ?? true,
  titleStatus: listing.titleStatus || 'clean_title',
  showAddress: listing.showAddress ?? true,
  photos: (listing.photos || []).map((photo) => ({ id: String(photo._id), url: photo.url })),
});

/** Save the advert. Only an unsold parcel without a current or upcoming lease can be published. */
export async function saveListing(owner, parcelId, body = {}) {
  const parcel = await findOwned(LandParcel, owner, parcelId, 'Parcel', { status: 'active' });
  const published = body.published === true;
  if (published && !parcel.listing.published) {
    await assertVerifiedEmail(owner);
    await assertVerifiedHost(owner);
  }
  if (published && parcel.listing.blockedReason) throw new LandError(`JPTL took this listing down: ${parcel.listing.blockedReason} Contact us to publish it again.`, 409);
  if (published && parcel.soldAt) throw new LandError(`${parcel.label} is marked as sold, so it can’t be advertised.`, 409);
  if (published && await LandLease.exists({ parcel: parcel._id, occupiedUntil: { $gte: todayAsDate() } })) {
    throw new LandError(`${parcel.label} has a current or upcoming lease, so it can’t be advertised.`, 409);
  }
  const listingType = choice(body.listingType, 'listing type', LISTING_TYPES, parcel.listing?.listingType || 'rent');
  const offersRent = listingType === 'rent' || listingType === 'rent_or_sale';
  const offersSale = listingType === 'sale' || listingType === 'rent_or_sale';
  const changes = {
    'listing.published': published,
    'listing.listingType': listingType,
    'listing.headline': text(body.headline, 'Headline', { required: published, max: 120 }),
    'listing.description': text(body.description, 'Description', { max: 3000 }),
    'listing.askingRate': offersRent ? number(body.askingRate, 'Asking rent', { min: 0.01, max: 1e6, fallback: null }) : null,
    'listing.salePrice': offersSale ? number(body.salePrice, 'Asking sale price', { min: 1, max: 1e12, fallback: null }) : null,
    'listing.salePriceBasis': choice(body.salePriceBasis, 'sale price basis', SALE_PRICE_BASES, parcel.listing?.salePriceBasis || 'total'),
    'listing.negotiable': body.negotiable !== false,
    'listing.titleStatus': choice(body.titleStatus, 'title status', TITLE_STATUSES, parcel.listing?.titleStatus || 'clean_title'),
    'listing.showAddress': body.showAddress !== false,
  };
  if (published && !parcel.listing.published) changes['listing.publishedAt'] = new Date();
  // Booking a lease bumps leaseVersion and takes the advert down, so a lease saved meanwhile wins.
  const updated = await LandParcel.findOneAndUpdate({ _id: parcel._id, status: 'active', leaseVersion: parcel.leaseVersion, ...(published && { 'listing.blockedReason': { $in: ['', null] }, soldAt: null }) }, { $set: changes }, { returnDocument: 'after' }).lean();
  if (!updated) throw new LandError('This parcel was just changed. Reload and try again.', 409);
  if (published !== parcel.listing.published) await audit(owner, published ? 'LAND_LISTING_PUBLISHED' : 'LAND_LISTING_UNPUBLISHED', 'LandParcel', parcel._id, parcel.label);
  return formatListing(updated);
}

/** Mark a parcel as sold. Unpublishes the listing and optionally closes the winning buyer inquiry. */
export async function markParcelSold(owner, parcelId, body = {}) {
  const parcel = await findOwned(LandParcel, owner, parcelId, 'Parcel', { status: 'active' });
  if (await LandLease.exists({ parcel: parcel._id, occupiedUntil: { $gte: todayAsDate() } })) {
    throw new LandError(`${parcel.label} has a current or upcoming lease, so it can’t be marked as sold yet.`, 409);
  }
  const soldPrice = number(body.soldPrice, 'Sale price', { min: 1, max: 1e12, fallback: null });
  const buyerName = text(body.buyerName, 'Buyer name', { max: 200 });
  const soldAt = new Date();
  const updated = await LandParcel.findOneAndUpdate(
    { _id: parcel._id, status: 'active', leaseVersion: parcel.leaseVersion },
    { $set: { soldAt, soldPrice, buyerName, 'listing.published': false }, $inc: { leaseVersion: 1 } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new LandError('This parcel was just changed. Reload and try again.', 409);
  if (body.inquiryId) {
    await LandInquiry.updateOne({ _id: body.inquiryId, owner, parcel: parcel._id }, { $set: { stage: 'won' } });
  }
  await audit(owner, 'LAND_PARCEL_SOLD', 'LandParcel', parcel._id, buyerName ? `${parcel.label} → ${buyerName}` : parcel.label);
  return { soldAt: asDate(updated.soldAt), soldPrice: updated.soldPrice ?? null, buyerName: updated.buyerName || '', listing: formatListing(updated) };
}

/** Clear the sold status on a parcel so it can be listed or leased again. */
export async function unmarkParcelSold(owner, parcelId) {
  const parcel = await findOwned(LandParcel, owner, parcelId, 'Parcel', { status: 'active' });
  const updated = await LandParcel.findOneAndUpdate(
    { _id: parcel._id, status: 'active' },
    { $set: { soldAt: null, soldPrice: null, buyerName: '' } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new LandError('Parcel not found.', 404);
  await audit(owner, 'LAND_PARCEL_UNSOLD', 'LandParcel', parcel._id, parcel.label);
  return { soldAt: null, soldPrice: null, buyerName: '', listing: formatListing(updated) };
}

export async function addPhoto(owner, parcelId, file) {
  const parcel = await findOwned(LandParcel, owner, parcelId, 'Parcel', { status: 'active' });
  if (!isReceiptFile(file) || file.buffer.toString('ascii', 0, 5) === '%PDF-') throw new LandError('Photos must be PNG, JPG or WebP files.');
  if (parcel.listing.photos.length >= MAX_PHOTOS) throw new LandError(`A listing can have up to ${MAX_PHOTOS} photos.`, 409);
  const stored = await uploadListingPhotoToCloudinary(file.buffer).catch((error) => {
    console.error('Listing photo upload failed:', error.message);
    throw new LandError('The photo could not be uploaded. Please try again later.', 502);
  });
  const updated = await LandParcel.findOneAndUpdate(
    { _id: parcel._id, status: 'active', [`listing.photos.${MAX_PHOTOS - 1}`]: { $exists: false } },
    { $push: { 'listing.photos': { url: stored.secure_url, publicId: stored.public_id } } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) {
    await deleteListingPhotos([stored.public_id]);
    throw new LandError(`A listing can have up to ${MAX_PHOTOS} photos.`, 409);
  }
  return formatListing(updated);
}

export async function removePhoto(owner, parcelId, photoId) {
  const parcel = await findOwned(LandParcel, owner, parcelId, 'Parcel', { status: 'active' });
  const photo = parcel.listing.photos.find(({ _id }) => String(_id) === photoId);
  if (!photo) throw new LandError('Photo not found.', 404);
  const updated = await LandParcel.findOneAndUpdate({ _id: parcel._id }, { $pull: { 'listing.photos': { _id: photo._id } } }, { returnDocument: 'after' }).lean();
  await deleteListingPhotos([photo.publicId]);
  return formatListing(updated);
}
