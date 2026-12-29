import mongoose from 'mongoose';

const { Schema } = mongoose;
const ref = (model) => ({ type: Schema.Types.ObjectId, ref: model, required: true });

/* Land is kept apart from Property/Unit/Lease, which describe homes let to one resident. */

export const ZONING_TYPES = ['commercial', 'industrial', 'agricultural', 'residential', 'mixed_use', 'institutional', 'other'];
export const LISTING_TYPES = ['rent', 'sale', 'rent_or_sale'];
export const SALE_PRICE_BASES = ['total', 'per_sqm'];
export const TITLE_STATUSES = ['clean_title', 'tax_declaration', 'mortgaged', 'other'];
export const INQUIRY_INTENTS = ['rent', 'buy'];
export const PAYMENT_METHODS = ['bank_transfer', 'check', 'cash', 'e_wallet', 'other'];
export const PERMIT_TYPES = ['business_permit', 'fire_safety', 'locational_clearance', 'building_permit', 'occupancy_permit', 'ecc', 'insurance', 'other'];
export const INQUIRY_STAGES = ['new', 'contacted', 'visit', 'offer', 'won', 'lost'];
export const DOCUMENT_KINDS = ['contract', 'notarized_contract', 'title', 'tax_declaration', 'permit', 'plan', 'other'];
export const BILLING_FREQUENCIES = { monthly: 1, quarterly: 3, yearly: 12 };

/** A titled lot. `allocatedSqm` is the area already split into active parcels. */
const landSiteSchema = new Schema({
  owner: ref('User'),
  name: { type: String, required: true },
  address: { type: String, required: true },
  city: { type: String, required: true },
  province: { type: String, default: '' },
  areaSqm: { type: Number, required: true },
  allocatedSqm: { type: Number, default: 0 },
  titleNumber: { type: String, default: '' },
  taxDeclarationNumber: { type: String, default: '' },
  zoning: { type: String, enum: ZONING_TYPES, default: 'commercial' },
  roadFrontageM: { type: Number, default: null },
  utilities: {
    power: { type: Boolean, default: false },
    water: { type: Boolean, default: false },
    drainage: { type: Boolean, default: false },
    internet: { type: Boolean, default: false },
  },
  latitude: { type: Number, default: null },
  longitude: { type: Number, default: null },
  notes: { type: String, default: '' },
  status: { type: String, enum: ['active', 'archived'], default: 'active' },
}, { timestamps: true });
landSiteSchema.index({ owner: 1, status: 1 });

/** The leasable or sellable part of a site. `leaseVersion` stops two leases being booked at once. */
const landParcelSchema = new Schema({
  owner: ref('User'),
  site: ref('LandSite'),
  label: { type: String, required: true },
  areaSqm: { type: Number, required: true },
  notes: { type: String, default: '' },
  status: { type: String, enum: ['active', 'archived'], default: 'active' },
  leaseVersion: { type: Number, default: 0 },
  soldAt: { type: Date, default: null },
  soldPrice: { type: Number, default: null },
  buyerName: { type: String, default: '' },
  // The public advert. Booking a lease or marking sold unpublishes it.
  listing: {
    published: { type: Boolean, default: false },
    blockedReason: { type: String, default: '' }, // set when a superadmin takes the listing down
    publishedAt: { type: Date, default: null },
    listingType: { type: String, enum: LISTING_TYPES, default: 'rent' },
    headline: { type: String, default: '' },
    description: { type: String, default: '' },
    askingRate: { type: Number, default: null }, // per sqm a month; null means "ask"
    salePrice: { type: Number, default: null }, // total PHP or per sqm depending on salePriceBasis; null means "ask"
    salePriceBasis: { type: String, enum: SALE_PRICE_BASES, default: 'total' },
    negotiable: { type: Boolean, default: true },
    titleStatus: { type: String, enum: TITLE_STATUSES, default: 'clean_title' },
    showAddress: { type: Boolean, default: true },
    photos: [{ url: { type: String, required: true }, publicId: { type: String, required: true } }],
  },
}, { timestamps: true });
landParcelSchema.index({ owner: 1, site: 1, status: 1 });
landParcelSchema.index({ 'listing.published': 1, 'listing.publishedAt': -1 });

/** A company that leases land. People sign in for it through BusinessAccess. */
const businessTenantSchema = new Schema({
  owner: ref('User'),
  legalName: { type: String, required: true },
  tradeName: { type: String, default: '' },
  industry: { type: String, default: '' },
  tin: { type: String, default: '' }, // digits only
  registrationNumber: { type: String, default: '' }, // SEC, DTI or CDA
  contactName: { type: String, required: true },
  contactEmail: { type: String, default: '' },
  contactPhone: { type: String, default: '' },
  address: { type: String, default: '' },
}, { timestamps: true });
businessTenantSchema.index({ owner: 1, legalName: 1 });
businessTenantSchema.index({ owner: 1, tin: 1 }, { unique: true, partialFilterExpression: { tin: { $gt: '' } } });

const landLeaseSchema = new Schema({
  owner: ref('User'),
  site: ref('LandSite'),
  parcel: ref('LandParcel'),
  business: ref('BusinessTenant'),
  // Calendar dates at UTC midnight. endDate is the last day of the term.
  startDate: { type: Date, required: true },
  termMonths: { type: Number, required: true },
  endDate: { type: Date, required: true },
  // Last day the parcel is taken: endDate, or the termination date.
  occupiedUntil: { type: Date, required: true },
  rentBasis: { type: String, enum: ['fixed', 'per_sqm'], required: true },
  rentRate: { type: Number, required: true }, // pesos a month, or pesos per sqm a month
  billedAreaSqm: { type: Number, required: true }, // parcel area when the terms were agreed
  billingFrequency: { type: String, enum: Object.keys(BILLING_FREQUENCIES), default: 'monthly' },
  billingFrom: { type: Date, required: true }, // no bills before this date; older rent was handled elsewhere
  vatPercent: { type: Number, default: 0 },
  withholdingPercent: { type: Number, default: 0 }, // tax the company keeps back and pays to the BIR
  escalationPercent: { type: Number, default: 0 },
  escalationEveryMonths: { type: Number, default: 12 },
  rentFreeMonths: { type: Number, default: 0 },
  depositAmount: { type: Number, default: 0 },
  renewalYears: { type: Number, default: 0 },
  renewalNoticeDays: { type: Number, default: 180 },
  permittedUse: { type: String, default: '' },
  notes: { type: String, default: '' },
  terminatedOn: { type: Date, default: null },
  terminationReason: { type: String, default: '' },
  // Share of the unused rent the owner gives back when the lease ends early. 0 is no refund.
  refundPercent: { type: Number, default: 0 },
  depositReturn: {
    type: new Schema({ amount: Number, returnedOn: Date, method: String, reference: String, note: String }, { _id: false }),
    default: null,
  },
}, { timestamps: true });
landLeaseSchema.index({ owner: 1, startDate: -1 });
landLeaseSchema.index({ parcel: 1, startDate: 1 });

/** One billing period's rent. Amounts are fixed when the bill is created. */
const landBillSchema = new Schema({
  owner: ref('User'),
  lease: ref('LandLease'),
  periodStart: { type: Date, required: true }, // also the due date
  periodEnd: { type: Date, required: true },
  rent: { type: Number, required: true },
  vatPercent: { type: Number, required: true },
  vat: { type: Number, required: true },
  withholdingPercent: { type: Number, required: true },
  withholding: { type: Number, required: true },
  amountDue: { type: Number, required: true }, // rent + vat - withholding
  paidAmount: { type: Number, default: 0 },
  payments: [{
    amount: { type: Number, required: true },
    paidOn: { type: Date, required: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    reference: { type: String, default: '' },
  }],
  // Set once when the lease ends early: what comes off the amount due.
  creditAmount: { type: Number, default: 0 },
  creditedOn: { type: Date, default: null },
  refund: { type: new Schema({ amount: Number, paidOn: Date, method: String, reference: String }, { _id: false }), default: null },
  // The owner's own BIR invoice for this bill. JPTL does not issue it.
  invoiceNumber: { type: String, default: '' },
  invoiceDate: { type: Date, default: null },
  certificateReceivedOn: { type: Date, default: null }, // BIR Form 2307
  cancelled: { type: Boolean, default: false },
  cancelReason: { type: String, default: '' },
}, { timestamps: true });
landBillSchema.index({ lease: 1, periodStart: 1 }, { unique: true });
landBillSchema.index({ owner: 1, periodStart: -1 });

/** A permit or insurance the company needs for its lease. Without an issue date it is still needed. */
const landPermitSchema = new Schema({
  owner: ref('User'),
  lease: ref('LandLease'),
  type: { type: String, enum: PERMIT_TYPES, required: true },
  name: { type: String, default: '' }, // only for type 'other'
  reference: { type: String, default: '' },
  issuedOn: { type: Date, default: null },
  expiresOn: { type: Date, default: null },
  notes: { type: String, default: '' },
}, { timestamps: true });
landPermitSchema.index({ owner: 1, lease: 1 });

/** Lets a user with role 'business' see one company. The same user can have several. */
const businessAccessSchema = new Schema({ owner: ref('User'), business: ref('BusinessTenant'), user: ref('User') }, { timestamps: true });
businessAccessSchema.index({ user: 1, business: 1 }, { unique: true });
businessAccessSchema.index({ owner: 1 });

/** A payment a company says it made, waiting for the owner to accept it. */
const landPaymentProofSchema = new Schema({
  owner: ref('User'),
  bill: ref('LandBill'),
  business: ref('BusinessTenant'),
  submittedBy: ref('User'),
  amount: { type: Number, required: true },
  paidOn: { type: Date, required: true },
  method: { type: String, enum: PAYMENT_METHODS, required: true },
  reference: { type: String, default: '' },
  receipt: { publicId: String, format: String, resourceType: String, name: String },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
  rejectReason: { type: String, default: '' },
}, { timestamps: true });
landPaymentProofSchema.index({ bill: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });
landPaymentProofSchema.index({ owner: 1, status: 1 });
landPaymentProofSchema.index({ business: 1 });

/** A company or buyer interested in a parcel, from first contact to a signed lease or sale. */
const landInquirySchema = new Schema({
  owner: ref('User'),
  parcel: ref('LandParcel'),
  business: { type: Schema.Types.ObjectId, ref: 'BusinessTenant', default: null },
  lease: { type: Schema.Types.ObjectId, ref: 'LandLease', default: null },
  source: { type: String, enum: ['listing', 'manual'], required: true },
  intent: { type: String, enum: INQUIRY_INTENTS, default: 'rent' },
  companyName: { type: String, required: true },
  contactName: { type: String, required: true },
  email: { type: String, default: '' },
  phone: { type: String, default: '' },
  intendedUse: { type: String, default: '' },
  message: { type: String, default: '' },
  stage: { type: String, enum: INQUIRY_STAGES, default: 'new' },
  visitOn: { type: Date, default: null },
  offer: {
    type: new Schema({ rentBasis: String, rentRate: Number, termMonths: Number, startDate: Date, escalationPercent: Number, rentFreeMonths: Number, depositAmount: Number, salePrice: Number, paymentTerms: String }, { _id: false }),
    default: null,
  },
  lostReason: { type: String, default: '' },
  notes: [{ text: { type: String, required: true }, createdAt: { type: Date, default: Date.now } }],
}, { timestamps: true });
landInquirySchema.index({ owner: 1, createdAt: -1 });
landInquirySchema.index({ lease: 1 });

/** A private file kept with a site or one of its leases. Both sides can sign a lease's PDF. */
const landDocumentSchema = new Schema({
  owner: ref('User'),
  site: ref('LandSite'),
  lease: { type: Schema.Types.ObjectId, ref: 'LandLease', default: null },
  kind: { type: String, enum: DOCUMENT_KINDS, required: true },
  name: { type: String, required: true },
  shared: { type: Boolean, default: false }, // the company on the lease can open it
  file: { publicId: String, format: String, resourceType: String, name: String, size: Number, sha256: String },
  signingRequestedAt: { type: Date, default: null },
  signatures: [new Schema({
    party: { type: String, enum: ['owner', 'company'], required: true },
    user: ref('User'),
    name: String,
    title: String,
    email: String,
    ip: String,
    imagePublicId: String,
    signedAt: Date,
  }, { _id: false })],
}, { timestamps: true });
landDocumentSchema.index({ owner: 1, createdAt: -1 });
landDocumentSchema.index({ lease: 1 });

/** A land lease a company records itself, for an owner who isn't on JPTL. Private to that login. */
const companyLeaseSchema = new Schema({
  user: ref('User'),
  location: { type: String, required: true },
  landowner: { type: String, required: true },
  landownerContact: { type: String, default: '' },
  areaSqm: { type: Number, default: null },
  monthlyRent: { type: Number, default: null },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  notes: { type: String, default: '' },
}, { timestamps: true });
companyLeaseSchema.index({ user: 1, endDate: 1 });

export const LandSite = mongoose.model('LandSite', landSiteSchema);
export const LandParcel = mongoose.model('LandParcel', landParcelSchema);
export const BusinessTenant = mongoose.model('BusinessTenant', businessTenantSchema);
export const LandLease = mongoose.model('LandLease', landLeaseSchema);
export const LandBill = mongoose.model('LandBill', landBillSchema);
export const LandPermit = mongoose.model('LandPermit', landPermitSchema);
export const BusinessAccess = mongoose.model('BusinessAccess', businessAccessSchema);
export const LandPaymentProof = mongoose.model('LandPaymentProof', landPaymentProofSchema);
export const LandInquiry = mongoose.model('LandInquiry', landInquirySchema);
export const LandDocument = mongoose.model('LandDocument', landDocumentSchema);
export const CompanyLease = mongoose.model('CompanyLease', companyLeaseSchema);
