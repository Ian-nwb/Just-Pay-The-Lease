import mongoose from 'mongoose';

const { Schema } = mongoose;

/** One vote per member per post. Removing a vote deletes the document. */
const marketVoteSchema = new Schema(
  {
    postId: { type: Schema.Types.ObjectId, ref: 'MarketPost', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    value: { type: Number, enum: [1, -1], required: true },
  },
  { timestamps: true }
);

marketVoteSchema.index({ postId: 1, userId: 1 }, { unique: true });

export default mongoose.model('MarketVote', marketVoteSchema);
