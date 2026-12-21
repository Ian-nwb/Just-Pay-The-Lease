import mongoose from 'mongoose';

const { Schema } = mongoose;

/** A saved feed post, Quick Stay, home for rent or land parcel. createdAt is the "Date added" in the Bookmarks panel. */
const marketBookmarkSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetType: { type: String, enum: ['post', 'stay', 'home', 'land', 'parking'], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

marketBookmarkSchema.index({ userId: 1, targetType: 1, targetId: 1 }, { unique: true });
marketBookmarkSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model('MarketBookmark', marketBookmarkSchema);
