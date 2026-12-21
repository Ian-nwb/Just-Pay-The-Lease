import mongoose from 'mongoose';
import marketMediaSchema from './marketMedia.schema.js';

const { Schema } = mongoose;

export const LISTING_TYPES = ['renting', 'leasing', 'selling'];

/** A Market feed post: a listing or update published by a host. No comments by design. */
const marketPostSchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Who created it: the host, or a property manager acting for them.
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, trim: true, maxlength: 3000, default: '' },
    media: { type: [marketMediaSchema], default: [] },
    // Optional listing details, shown only when the author fills them in.
    location: { type: String, trim: true, maxlength: 160, default: '' },
    listingType: { type: String, enum: LISTING_TYPES, default: null },
    size: { type: String, trim: true, maxlength: 60, default: '' },
    contactPerson: { type: String, trim: true, maxlength: 160, default: '' },
    upvoteCount: { type: Number, default: 0 },
    downvoteCount: { type: Number, default: 0 },
    score: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'archived', 'removed'], default: 'active' },
  },
  { timestamps: true }
);

marketPostSchema.index({ status: 1, createdAt: -1, _id: -1 });
marketPostSchema.index({ status: 1, score: -1, createdAt: -1, _id: -1 });
marketPostSchema.index({ authorId: 1, status: 1, createdAt: -1 });

export default mongoose.model('MarketPost', marketPostSchema);
