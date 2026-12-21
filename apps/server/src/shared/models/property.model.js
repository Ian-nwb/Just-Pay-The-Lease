import mongoose from 'mongoose';

/**
 * What kind of building a property is. It also decides what a unit can be listed as on the
 * Market: a Quick Stay from a unit takes its stay type from here (see stayTypeForCategory).
 */
export const PROPERTY_TYPES = ['Condominium', 'Hotel', 'Apartment', 'House', 'Townhouse', 'Boarding house', 'Mixed use', 'Commercial'];
// Older values, kept so existing properties stay valid. New properties use PROPERTY_TYPES.
const LEGACY_CATEGORIES = ['Luxury', 'Studio', 'Penthouse', 'Residential'];
export const PROPERTY_CATEGORIES = [...PROPERTY_TYPES, ...LEGACY_CATEGORIES];
const STAY_TYPE_BY_CATEGORY = {
  Condominium: 'condo', Luxury: 'condo', Studio: 'condo', Penthouse: 'condo', Residential: 'condo', 'Mixed use': 'condo',
  Hotel: 'hotel',
  Apartment: 'apartment', 'Boarding house': 'apartment',
  House: 'house', Townhouse: 'house',
};
/** The Quick Stay type for a unit in this kind of property, or null if it can't be a stay. */
export const stayTypeForCategory = (category) => STAY_TYPE_BY_CATEGORY[category] || null;

const propertySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    timezone: { type: String, default: 'Asia/Manila', trim: true },
    renewalWindowDays: { type: Number, default: 60, min: 0, max: 365 },
    image: { type: String, default: '/images/default-property.jpg' },
    unitsCount: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    occupancyRate: { type: Number, default: 0 },
    category: {
      type: String,
      enum: PROPERTY_CATEGORIES,
      default: 'Residential',
    },
    featured: { type: Boolean, default: false },
    petsAllowed: { type: Boolean, default: false },
    parkingAvailable: { type: Boolean, default: false },
    accessCodes: {
      gateCode:     { type: String, default: '' },
      wifiSsid:     { type: String, default: '' },
      wifiPassword: { type: String, default: '' },
    },
    buildingRules: [{ type: String }],
    // How each utility is usually paid in this building. New units start from these; each unit
    // can still be set on its own (Rent Roll, Utility bills, Who pays).
    utilityDefaults: [{
      _id: false,
      utilityType: { type: String, enum: ['electricity', 'water', 'gas', 'internet', 'other'], required: true },
      mode: { type: String, enum: ['shared_actual', 'shared_fixed', 'own_meter', 'none'], required: true },
      monthlyShare: { type: Number, default: 0, min: 0 },
    }],
    landlord: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

propertySchema.index({ landlord: 1 });

export default mongoose.model('Property', propertySchema);
