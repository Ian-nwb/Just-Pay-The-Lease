import User from '../../shared/models/user.model.js';
import { LISTING_TYPES, LandParcel, LandSite, ZONING_TYPES } from '../../shared/models/land.model.js';
import { receiveInquiry } from '../landlord/land/landInquiries.service.js';
import { LandError, choice, number, requireId, text } from '../landlord/land/landInput.js';

const PAGE_SIZE = 24;

/** The only fields the public sees. Title numbers, notes and the owner's contact details stay private. */
function publicListing(parcel, site, owner) {
  const { listing } = parcel;
  return {
    id: String(parcel._id),
    listingType: listing.listingType || 'rent',
    headline: listing.headline,
    description: listing.description,
    askingRate: listing.askingRate,
    salePrice: listing.salePrice ?? null,
    salePriceBasis: listing.salePriceBasis || 'total',
    negotiable: listing.negotiable ?? true,
    titleStatus: listing.titleStatus || 'clean_title',
    areaSqm: parcel.areaSqm,
    zoning: site.zoning,
    roadFrontageM: site.roadFrontageM,
    utilities: site.utilities,
    city: site.city,
    province: site.province,
    ...(listing.showAddress ? { address: site.address, latitude: site.latitude, longitude: site.longitude } : {}),
    photos: listing.photos.map((photo) => photo.url),
    listedBy: owner.company || `${owner.firstName} ${owner.lastName}`.trim(),
    publishedAt: listing.publishedAt,
  };
}

const LIVE = { status: 'active', 'listing.published': true, soldAt: null };

export async function searchListings(query = {}) {
  const search = text(query.q, 'Search', { max: 100 });
  const pattern = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const page = number(query.page, 'Page', { min: 1, max: 1000, integer: true, fallback: 1 });
  const minSqm = number(query.minSqm, 'Smallest area', { fallback: 0 });
  const maxSqm = number(query.maxSqm, 'Largest area', { fallback: 1e10 });
  const parcelMatch = { ...LIVE, areaSqm: { $gte: minSqm, $lte: maxSqm } };
  const typeParam = query.type || query.listingType;
  if (typeParam) {
    const requested = choice(typeParam, 'listing type', LISTING_TYPES);
    if (requested === 'rent') {
      parcelMatch.$or = [{ 'listing.listingType': { $in: ['rent', 'rent_or_sale'] } }, { 'listing.listingType': { $exists: false } }];
    } else if (requested === 'sale') {
      parcelMatch['listing.listingType'] = { $in: ['sale', 'rent_or_sale'] };
    } else {
      parcelMatch['listing.listingType'] = 'rent_or_sale';
    }
  }
  const siteFilter = { 'site.status': 'active' };
  if (query.zoning) siteFilter['site.zoning'] = choice(query.zoning, 'zoning', ZONING_TYPES);
  if (search) siteFilter.$or = ['site.city', 'site.province', 'listing.headline'].map((field) => ({ [field]: pattern }));

  const [result] = await LandParcel.aggregate([
    { $match: parcelMatch },
    { $lookup: { from: LandSite.collection.name, localField: 'site', foreignField: '_id', as: 'site' } },
    { $unwind: '$site' },
    { $match: siteFilter },
    { $lookup: { from: User.collection.name, localField: 'owner', foreignField: '_id', as: 'ownerDoc', pipeline: [{ $match: { status: 'active' } }, { $project: { firstName: 1, lastName: 1, company: 1 } }] } },
    { $unwind: '$ownerDoc' },
    { $sort: { 'listing.publishedAt': -1, _id: -1 } },
    { $facet: { items: [{ $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }], count: [{ $count: 'total' }] } },
  ]);
  const total = result.count[0]?.total || 0;
  return { items: result.items.map((parcel) => publicListing(parcel, parcel.site, parcel.ownerDoc)), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function findLive(id) {
  const parcel = await LandParcel.findOne({ _id: requireId(id, 'Listing'), ...LIVE }).lean();
  const [site, owner] = parcel ? await Promise.all([
    LandSite.findOne({ _id: parcel.site, status: 'active' }).lean(),
    User.findOne({ _id: parcel.owner, status: 'active' }).select('firstName lastName company').lean(),
  ]) : [];
  if (!site || !owner) throw new LandError('This land is no longer listed.', 404);
  return { parcel, site, owner };
}

export async function getListing(id) {
  const { parcel, site, owner } = await findLive(id);
  return publicListing(parcel, site, owner);
}

export async function sendInquiry(id, body = {}) {
  const { parcel } = await findLive(id);
  if (body.website) return; // hidden field that only bots fill in; let them think it worked
  await receiveInquiry(parcel, body);
}
