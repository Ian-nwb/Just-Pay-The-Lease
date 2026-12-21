import mongoose from 'mongoose';
import marketMediaSchema from './marketMedia.schema.js';

const { Schema } = mongoose;

// Keep in step with stayTypeForCategory in property.model.js and STAY_TYPE_LABELS in the client.
export const STAY_TYPES = ['condo', 'hotel', 'apartment', 'house'];
export const STAY_AMENITIES = ['Wi-Fi', 'Aircon', 'Pool', 'Parking', 'Kitchen', 'Washer', 'Gym', 'Workspace', 'TV', 'Pet-friendly'];

/** A short-term stay (condo unit or hotel room) listed on the Market. */
const quickStaySchema = new Schema(
  {
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Who created it: the host, or a property manager acting for them.
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 3000, default: '' },
    stayType: { type: String, enum: STAY_TYPES, required: true },
    location: { type: String, required: true, trim: true, maxlength: 160, index: true },
    pricePerNight: { type: Number, required: true, min: 0 },
    maxGuests: { type: Number, required: true, min: 1, max: 50 },
    // 0 = studio. Null when the host leaves it out (e.g. some hotel rooms).
    bedrooms: { type: Number, min: 0, max: 20, default: null },
    // Set when the stay was listed from one of the host's vacant units (rented nightly while empty).
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit', default: null },
    amenities: { type: [{ type: String, enum: STAY_AMENITIES }], default: [] },
    checkInTime: { type: String, default: '14:00' },
    checkOutTime: { type: String, default: '12:00' },
    houseRules: { type: String, trim: true, maxlength: 1000, default: '' },
    media: { type: [marketMediaSchema], default: [] },
    // 'instant' is reserved for a later phase (automatic confirmation with payment). Only 'request' is accepted now.
    bookingMode: { type: String, enum: ['request', 'instant'], default: 'request' },
    status: { type: String, enum: ['active', 'paused', 'archived'], default: 'active' },
  },
  { timestamps: true }
);

quickStaySchema.index({ status: 1, createdAt: -1, _id: -1 });
quickStaySchema.index({ hostId: 1, status: 1, createdAt: -1 });

export default mongoose.model('QuickStay', quickStaySchema);
