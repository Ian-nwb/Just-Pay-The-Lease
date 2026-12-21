import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * A message in a Market inquiry thread. Photos are host-only and stored as
 * authenticated Cloudinary assets (imagePrivate), so the URL is signed on read.
 */
const marketMessageSchema = new Schema(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'MarketConversation', required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, trim: true, maxlength: 2000, default: '' },
    imageUrl: { type: String, default: '' },
    imagePublicId: { type: String, default: '' },
    imageFormat: { type: String, default: '' },
    imagePrivate: { type: Boolean, default: false },
    // Sent by the host's auto-reply, not by the host. Never counts as host activity.
    isAutomated: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

marketMessageSchema.index({ conversationId: 1, createdAt: 1 });

export default mongoose.model('MarketMessage', marketMessageSchema);
