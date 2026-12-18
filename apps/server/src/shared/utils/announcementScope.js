/**
 * Which announcements a resident may see: their own landlord's, addressed either to
 * every building or to the resident's building. Returns null when they have no landlord.
 */
export function residentAnnouncementFilter({ landlordId, propertyId }) {
  if (!landlordId) return null;
  return { author: landlordId, property: { $in: propertyId ? [null, propertyId] : [null] } };
}
