import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Light activity log for the personalised "For you" feed: posts a member opened and places they
 * searched. Kept 120 days, then removed by MongoDB (TTL index).
 */
const marketActivitySchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['view', 'search'], required: true },
  postId: { type: Schema.Types.ObjectId, ref: 'MarketPost', default: null },
  query: { type: String, trim: true, maxlength: 100, default: '' },
  createdAt: { type: Date, default: Date.now },
});

marketActivitySchema.index({ userId: 1, createdAt: -1 });
marketActivitySchema.index({ createdAt: 1 }, { expireAfterSeconds: 120 * 24 * 60 * 60 });

export default mongoose.model('MarketActivity', marketActivitySchema);
