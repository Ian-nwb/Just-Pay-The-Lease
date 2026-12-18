import Announcement from '../../../shared/models/announcements.model.js';
import User from '../../../shared/models/user.model.js';
import TenantProfile from '../../../shared/models/tenantProfile.model.js';
import Property from '../../../shared/models/property.model.js';
import { residentAnnouncementFilter } from '../../../shared/utils/announcementScope.js';

async function getResidentFilter(tenantId) {
  const [tenant, profile] = await Promise.all([
    User.findById(tenantId).select('landlord').lean(),
    TenantProfile.findOne({ user: tenantId }).select('property').lean(),
  ]);
  const property = profile?.property ? await Property.findById(profile.property).select('landlord').lean() : null;
  return residentAnnouncementFilter({ landlordId: tenant?.landlord || property?.landlord, propertyId: profile?.property });
}

export async function getTenantFeed(tenantId, { category, search, page = 1, limit = 20 }) {
  const query = await getResidentFilter(tenantId);
  if (!query) {
    return { announcements: [], meta: { total: 0, page: 1, pages: 0 } };
  }

  if (category && category !== 'All') {
    query.category = category;
  }

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { content: { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (page - 1) * limit;

  const [rawAnnouncements, total] = await Promise.all([
    Announcement.find(query)
      .populate('author', 'firstName lastName role')
      .sort({ isPinned: -1, createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    Announcement.countDocuments(query),
  ]);

  const announcements = rawAnnouncements.map((a) => ({
    ...a,
    id: a._id,
    body: a.content,
  }));

  return {
    announcements,
    meta: {
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
    },
  };
}

export async function getAnnouncementById(tenantId, announcementId) {
  const filter = await getResidentFilter(tenantId);
  const notice = filter && await Announcement.findOne({ _id: announcementId, ...filter }).populate('author', 'firstName lastName role');
  if (!notice) {
    throw new Error('Notice not found');
  }
  return notice;
}
