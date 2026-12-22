import mongoose from 'mongoose';

/** A phone with the app installed. A phone belongs to whoever signed in on it last. */
const phoneSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Firebase installation ID: the address Firebase sends to.
    fid: { type: String, required: true, unique: true },
    platform: { type: String, enum: ['ios', 'android'], required: true },
    // When the sign-in on this phone was issued. A later password change stops its alerts.
    signedInAt: { type: Date, required: true },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// The app checks in every time it opens; phones unused for 60 days are forgotten.
phoneSchema.index({ lastSeenAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

export default mongoose.model('Phone', phoneSchema);
