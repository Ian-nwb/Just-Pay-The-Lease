/**
 * What kind of building a property is, and what its units can be listed as on the Market.
 * Keep in step with PROPERTY_TYPES and stayTypeForCategory in
 * apps/server/src/shared/models/property.model.js.
 */
export const PROPERTY_TYPES = ['Condominium', 'Hotel', 'Apartment', 'House', 'Townhouse', 'Boarding house', 'Mixed use', 'Commercial'];

const STAY_TYPE_BY_CATEGORY = {
  Condominium: 'condo', Luxury: 'condo', Studio: 'condo', Penthouse: 'condo', Residential: 'condo', 'Mixed use': 'condo',
  Hotel: 'hotel',
  Apartment: 'apartment', 'Boarding house': 'apartment',
  House: 'house', Townhouse: 'house',
};

/** The Quick Stay type for a unit in this kind of property, or null (commercial) if it can't be a stay. */
export const stayTypeForCategory = (category) => STAY_TYPE_BY_CATEGORY[category] || null;
