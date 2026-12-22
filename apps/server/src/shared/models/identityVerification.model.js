import mongoose from 'mongoose';

const { Schema } = mongoose;

/** Government IDs accepted in the Philippines. */
export const ID_TYPES = {
  philsys: 'National ID (PhilSys)',
  passport: 'Passport',
  drivers_license: 'Driver’s license',
  umid: 'UMID',
  prc: 'PRC ID',
  postal: 'Postal ID',
  voters: 'Voter’s ID',
  other: 'Other government ID',
};

// A private Cloudinary file (authenticated delivery): read only through the superadmin API.
const fileSchema = new Schema({
  url: { type: String, required: true },
  publicId: { type: String, required: true },
  resourceType: { type: String, default: 'image' },
}, { _id: false });

/**
 * One ID + selfie submission by a host. A superadmin compares the selfie with the ID photo by
 * eye and approves or rejects it. Rejected files are deleted; a host may then submit again.
 */
const identityVerificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  idType: { type: String, enum: Object.keys(ID_TYPES), required: true },
  legalName: { type: String, trim: true, maxlength: 160, required: true },
  idFront: { type: fileSchema, required: true },
  idBack: { type: fileSchema, default: null },
  selfie: { type: fileSchema, required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  rejectReason: { type: String, trim: true, maxlength: 250, default: '' },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true });

identityVerificationSchema.index({ status: 1, createdAt: 1 });
identityVerificationSchema.index({ user: 1, createdAt: -1 });
// At most one submission waiting for review per person.
identityVerificationSchema.index({ user: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

const IdentityVerification = mongoose.model('IdentityVerification', identityVerificationSchema);
export default IdentityVerification;
