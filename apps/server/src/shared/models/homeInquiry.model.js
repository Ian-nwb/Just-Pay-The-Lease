import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Someone without an account asking about a home. It is one conversation: the landlord answers
 * in Messages, the renter through a private link (see homeInquiries.service.js).
 */
const homeInquirySchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  property: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
  unit: { type: Schema.Types.ObjectId, ref: 'Unit', required: true },
  headline: { type: String, required: true }, // copied, so the conversation still makes sense after the listing changes
  unitName: { type: String, required: true }, // for the landlord only
  name: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, default: '' },
  moveIn: { type: String, default: '' }, // YYYY-MM-DD
  messages: [{
    from: { type: String, enum: ['renter', 'owner'], required: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // who answered, for owner messages
    body: { type: String, required: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  }],
  lastMessageAt: { type: Date, default: Date.now },
  unread: { type: Number, default: 0 }, // renter messages nobody on the landlord's side has opened
  renterSeenAt: { type: Date, default: Date.now },
  closedAt: { type: Date, default: null },
}, { timestamps: true });
homeInquirySchema.index({ owner: 1, lastMessageAt: -1 });
homeInquirySchema.index({ property: 1, lastMessageAt: -1 });

export default mongoose.model('HomeInquiry', homeInquirySchema);
