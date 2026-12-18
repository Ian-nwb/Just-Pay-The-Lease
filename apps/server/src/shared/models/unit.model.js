import mongoose from 'mongoose';

/** Kinds of home a vacant unit can be advertised as. */
export const HOME_TYPES = { apartment: 'Apartment', condo: 'Condo', house: 'House', townhouse: 'Townhouse', studio: 'Studio', room: 'Room' };

const unitSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true }, // e.g. "Unit 14B"
    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
    },
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    monthlyRent: { type: Number, required: true },
    hasParking: { type: Boolean, default: false },
    parkingSpot: { type: String, default: null },
    parkingFee: { type: Number, default: 0 },
    utilityBilling: [{
      utilityType: { type: String, enum: ['electricity', 'water', 'gas', 'internet', 'other'], required: true },
      billingMode: { type: String, enum: ['separate_meter', 'shared_meter'], required: true },
      monthlyShare: { type: Number, default: 0, min: 0 },
      // fixed_in_rent: monthlyShare is added to each rent invoice.
      // actual_bill: charged from posted source bills (UtilityBill); monthlyShare is only a split weight.
      chargeMode: { type: String, enum: ['fixed_in_rent', 'actual_bill'], default: 'fixed_in_rent' },
      notes: { type: String, default: '', maxlength: 300 },
    }],
    petsAllowed: { type: Boolean, default: null },
    bedrooms: { type: Number, default: 0 },
    bathrooms: { type: Number, default: 1 },
    sqft: { type: Number, required: true },
    status: {
      type: String,
      enum: ['occupied', 'vacant', 'maintenance'],
      default: 'vacant',
    },
    isActive: { type: Boolean, default: true, index: true },
    leaseStart: { type: Date, default: null },
    leaseType: { type: String, enum: ['fixed_term', 'indefinite'], default: 'fixed_term' },
    leaseEnd: { type: Date, default: null },
    // The public advert. Only a vacant unit is ever shown.
    listing: {
      published: { type: Boolean, default: false },
      blockedReason: { type: String, default: '' }, // set when a superadmin takes the listing down
      publishedAt: { type: Date, default: null },
      headline: { type: String, default: '' },
      description: { type: String, default: '' },
      homeType: { type: String, enum: Object.keys(HOME_TYPES), default: 'apartment' },
      areaSqm: { type: Number, default: null }, // asked again here because `sqft` holds either unit in practice
      showAddress: { type: Boolean, default: false },
      photos: [{ url: { type: String, required: true }, publicId: { type: String, required: true } }],
    },
  },
  { timestamps: true }
);

unitSchema.index({ property: 1 });
unitSchema.index({ tenant: 1 });
unitSchema.index({ 'listing.published': 1, 'listing.publishedAt': -1 });

// Moving a tenant in takes the advert down for good, so it doesn't come back by itself when they leave.
unitSchema.pre('save', function unlistWhenTaken() {
  if (this.listing?.published && (this.tenant || this.status !== 'vacant')) this.listing.published = false;
});

export default mongoose.model('Unit', unitSchema);
