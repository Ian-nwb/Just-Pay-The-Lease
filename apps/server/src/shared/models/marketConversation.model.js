import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * A private inquiry thread between a member (inquirer) and the host of one post or stay.
 * One thread per inquirer per listing: threadKey = `<contextType>:<contextId>:<inquirerId>`.
 *
 * Unread invariant: only the participant's own POST /read clears their count.
 * Automated replies add to the inquirer's count and never touch ownerUnreadCount.
 */
const marketConversationSchema = new Schema(
  {
    threadKey: { type: String, required: true, unique: true },
    contextType: { type: String, enum: ['post', 'stay'], required: true },
    postId: { type: Schema.Types.ObjectId, ref: 'MarketPost', default: null },
    stayId: { type: Schema.Types.ObjectId, ref: 'QuickStay', default: null },
    // Listing title when the thread started; notifications use it if the listing is later removed.
    contextTitle: { type: String, trim: true, maxlength: 200, default: '' },
    inquirerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    lastMessageAt: { type: Date, default: null },
    lastMessagePreview: { type: String, default: '' },
    inquirerUnreadCount: { type: Number, default: 0 },
    ownerUnreadCount: { type: Number, default: 0 },
    autoReplySent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

marketConversationSchema.index({ inquirerId: 1, lastMessageAt: -1 });
marketConversationSchema.index({ ownerId: 1, lastMessageAt: -1 });

export default mongoose.model('MarketConversation', marketConversationSchema);
