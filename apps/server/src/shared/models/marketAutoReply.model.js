import mongoose from 'mongoose';

const { Schema } = mongoose;

/** A host's automated reply to the first message of a new inquiry thread. */
const marketAutoReplySchema = new Schema(
  {
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    enabled: { type: Boolean, default: false },
    message: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('MarketAutoReply', marketAutoReplySchema);
