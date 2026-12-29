import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const { Schema } = mongoose;

const USER_ROLES = ['tenant', 'landlord', 'staff', 'business', 'superadmin'];
// Roles one account can combine (renting, living somewhere, hosting, a company). Staff and
// superadmin accounts stay single-role and invite-only.
const COMBINABLE_ROLES = ['tenant', 'landlord', 'business'];

const userSchema = new Schema(
  {
    firstName: { type: String, required: true, trim: true },
    middleName: { type: String, trim: true, default: '' },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Existing accounts default to verified so nobody is locked out; new self-signups set this to false.
    emailVerified: { type: Boolean, default: true },
    emailVerifiedAt: { type: Date, default: null },
    emailVerificationToken: { type: String, select: false },
    emailVerificationCode: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    emailVerificationSentAt: { type: Date, select: false },
    phone: { type: String, trim: true, default: '' },
    company: { type: String, trim: true, default: '' },
    officePhone: { type: String, trim: true, default: '' },
    timezone: { type: String, trim: true, default: 'Asia/Manila' },
    preferences: { type: Schema.Types.Mixed, default: {} },
    // Authenticator-app two-factor login. Secrets are AES-256-GCM encrypted; never selected by default.
    twoFactor: {
      enabled: { type: Boolean, default: false },
      method: { type: String, enum: ['totp', 'email'], default: 'totp' },
      emailCodeHash: { type: String, default: null, select: false },
      emailCodeExpiresAt: { type: Date, default: null, select: false },
      emailCodeAttempts: { type: Number, default: 0, select: false },
      emailCodeSentAt: { type: Date, default: null, select: false },
      secretEnc: { type: String, default: null, select: false },
      pendingSecretEnc: { type: String, default: null, select: false },
      lastUsedStep: { type: Number, default: 0, select: false },
      recoveryCodeHashes: { type: [String], default: [], select: false },
      enabledAt: { type: Date, default: null },
    },
    // Tenant-entered; shown to the landlord only when privacy.showEmergencyContactToLandlord is not false.
    emergencyContact: {
      name: { type: String, trim: true, maxlength: 120, default: '' },
      relationship: { type: String, trim: true, maxlength: 60, default: '' },
      phone: { type: String, trim: true, maxlength: 30, default: '' },
    },
    password: { type: String, required: true, select: false },
    // The main role: where the account lands after signing in. `roles` holds every role it has
    // (always including this one); the session token says which one is active right now.
    role: { type: String, enum: USER_ROLES, default: 'landlord' },
    roles: { type: [{ type: String, enum: USER_ROLES }], default: undefined },
    // Created by the person themselves (sign-up), not by a landlord: removing them as a resident
    // only unlinks the account, it is never deleted.
    selfRegistered: { type: Boolean, default: false },
    plan: { type: String, enum: ['starter', 'pro', 'enterprise'], default: 'starter' },
    documentExpirationReminderDays: { type: Number, enum: [15, 30, 60], default: 30 },
    onboardingCompleted: { type: Boolean, default: false },
    // Started "List your property" but hasn't finished host setup: Hosting stays hidden, and
    // the person can cancel to drop the landlord role again.
    hostingPending: { type: Boolean, default: false },
    // ID + selfie check a superadmin reviews before a host's listings can go public. The photos
    // live on IdentityVerification; this is the summary every publish check reads.
    identity: {
      status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none' },
      verifiedAt: { type: Date, default: null },
      rejectReason: { type: String, trim: true, maxlength: 250, default: '' },
    },
    landlord: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    staffType: { type: String, enum: ['property_manager', 'technician'], default: 'property_manager' },
    propertyAssignments: [{ type: Schema.Types.ObjectId, ref: 'Property' }],
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    tenantApprovalStatus: { type: String, enum: ['not_required', 'pending', 'approved', 'rejected'], default: 'not_required' },
    approvalRequestedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    avatarUrl: { type: String, default: '' },
    passwordChangedAt: { type: Date, default: null, select: false },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

userSchema.index({ landlord: 1, role: 1 });
userSchema.index({ landlord: 1, roles: 1 });

// Keep `roles` complete: it always contains the main role (also covers insertMany, which validates).
userSchema.pre('validate', function () {
  const roles = new Set(this.roles || []);
  roles.add(this.role);
  this.roles = [...roles];
});

// Hash password automatically before saving (no 'next' parameter in async hooks)
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  if (!this.isNew) this.passwordChangedAt = new Date(); // ends long-lived mobile logins
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare input password with stored hashed password
userSchema.methods.comparePassword = async function (enteredPassword) {
  if (!enteredPassword || !this.password) return false;
  return bcrypt.compare(enteredPassword, this.password);
};

// Generate a secure reset token, store hashed version, return the raw token
userSchema.methods.createPasswordResetToken = function () {
  const rawToken = crypto.randomBytes(32).toString('hex');
  this.passwordResetToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  this.passwordResetExpires = Date.now() + 30 * 60 * 1000; // 30 minutes
  return rawToken;
};

// Generate a 24-hour email verification token + 6-digit code, storing only their SHA-256 hashes.
userSchema.methods.createEmailVerification = function () {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const code = String(crypto.randomInt(100000, 1000000));
  this.emailVerificationToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  this.emailVerificationCode = crypto.createHash('sha256').update(code).digest('hex');
  this.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
  this.emailVerificationSentAt = new Date();
  return { rawToken, code };
};

const User = mongoose.model('User', userSchema);

/** Every role an account has, for documents saved before `roles` existed too. */
const rolesOf = (user) => (user?.roles?.length ? [...new Set([user.role, ...user.roles].filter(Boolean))] : [user?.role].filter(Boolean));

export { User, USER_ROLES, COMBINABLE_ROLES, rolesOf };
export default User;
