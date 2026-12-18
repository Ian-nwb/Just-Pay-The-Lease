import HomeInquiry from '../../../shared/models/homeInquiry.model.js';
import { LandInquiry, LandLease, LandParcel, LandSite } from '../../../shared/models/land.model.js';
import Property from '../../../shared/models/property.model.js';
import Unit from '../../../shared/models/unit.model.js';
import { formatHomeListing } from '../../homes/homes.service.js';
import { formatListing } from '../land/landListings.service.js';
import { todayAsDate } from '../land/landShared.js';

const statusOf = (listing) => (listing.blockedReason ? 'blocked' : listing.published ? 'listed' : 'unlisted');
const countBy = async (Model, match, field, fresh) => new Map((await Model.aggregate([
  { $match: match },
  { $group: { _id: `$${field}`, total: { $sum: 1 }, fresh: { $sum: { $cond: [fresh, 1, 0] } } } },
])).map((row) => [String(row._id), { total: row.total, fresh: row.fresh }]));
const NONE = { total: 0, fresh: 0 };

/** Everything the landlord can advertise: vacant units and free parcels, with their inquiries. */
export async function getListings(owner) {
  const [properties, sites, leased] = await Promise.all([
    Property.find({ landlord: owner, status: { $ne: 'inactive' } }).select('name city').lean(),
    LandSite.find({ owner, status: 'active' }).select('name city province zoning').lean(),
    LandLease.find({ owner, occupiedUntil: { $gte: todayAsDate() } }).distinct('parcel'),
  ]);
  const [units, parcels] = await Promise.all([
    Unit.find({ property: { $in: properties.map(({ _id }) => _id) }, status: 'vacant', tenant: null, isActive: { $ne: false } }).lean(),
    LandParcel.find({ owner, status: 'active', site: { $in: sites.map(({ _id }) => _id) }, _id: { $nin: leased } }).lean(),
  ]);
  const [homeCounts, landCounts] = await Promise.all([
    countBy(HomeInquiry, { unit: { $in: units.map(({ _id }) => _id) } }, 'unit', { $gt: ['$unread', 0] }),
    countBy(LandInquiry, { parcel: { $in: parcels.map(({ _id }) => _id) } }, 'parcel', { $eq: ['$stage', 'new'] }),
  ]);
  const propertyById = new Map(properties.map((property) => [String(property._id), property]));
  const siteById = new Map(sites.map((site) => [String(site._id), site]));

  const homes = units.map((unit) => {
    const property = propertyById.get(String(unit.property));
    const listing = formatHomeListing(unit);
    return {
      kind: 'home', id: String(unit._id), name: unit.label, place: property.name, city: property.city, rent: unit.monthlyRent,
      listing, status: statusOf(listing), publishedAt: unit.listing?.publishedAt || null, inquiries: homeCounts.get(String(unit._id)) || NONE,
    };
  });
  const land = parcels.map((parcel) => {
    const site = siteById.get(String(parcel.site));
    const listing = formatListing(parcel);
    return {
      kind: 'land', id: String(parcel._id), name: parcel.label, place: site.name, city: site.city, province: site.province, zoning: site.zoning, areaSqm: parcel.areaSqm,
      rent: listing.askingRate ? Math.round(listing.askingRate * parcel.areaSqm) : null,
      listing, status: statusOf(listing), publishedAt: parcel.listing?.publishedAt || null, inquiries: landCounts.get(String(parcel._id)) || NONE,
    };
  });
  const order = { blocked: 0, listed: 1, unlisted: 2 };
  return [...homes, ...land].sort((a, b) => order[a.status] - order[b.status] || a.place.localeCompare(b.place) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}
