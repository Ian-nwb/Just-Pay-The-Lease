import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * A tenant's request to book a Quick Stay. checkIn/checkOut are calendar dates
 * stored at UTC midnight; checkOut is the departure day (nights = checkOut - checkIn).
 * Price fields are computed on the server when the request is made.
 */
const stayBookingRequestSchema = new Schema(
  {
    stayId: { type: Schema.Types.ObjectId, ref: 'QuickStay', required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    checkIn: { type: Date, required: true },
    checkOut: { type: Date, required: true },
    nights: { type: Number, required: true, min: 1 },
    guests: { type: Number, required: true, min: 1 },
    pricePerNight: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'declined', 'cancelled'], default: 'pending' },
    respondedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

stayBookingRequestSchema.index({ hostId: 1, status: 1, createdAt: -1 });
stayBookingRequestSchema.index({ tenantId: 1, createdAt: -1 });
stayBookingRequestSchema.index({ stayId: 1, status: 1, checkIn: 1 });

export default mongoose.model('StayBookingRequest', stayBookingRequestSchema);
