import mongoose from 'mongoose';
import marketMediaSchema from './marketMedia.schema.js';

const { Schema } = mongoose;

export const PARKING_VEHICLES = ['car', 'motorcycle', 'suv_van'];

/**
 * A parking slot a landlord rents out by the month, listed on the Market. Like a vacant unit, it
 * only shows while it is available; marking it rented takes it off the Market.
 */
const parkingSpaceSchema = new Schema(
  {
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    property: { type: Schema.Types.ObjectId, ref: 'Property', default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    label: { type: String, trim: true, maxlength: 40, default: '' }, // slot number, e.g. "B2-14"
    location: { type: String, required: true, trim: true, maxlength: 160 },
    vehicle: { type: String, enum: PARKING_VEHICLES, default: 'car' },
    covered: { type: Boolean, default: true },
    monthlyRate: { type: Number, required: true, min: 1 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    media: { type: [marketMediaSchema], default: [] },
    status: { type: String, enum: ['available', 'rented', 'archived'], default: 'available' },
  },
  { timestamps: true }
);

parkingSpaceSchema.index({ status: 1, createdAt: -1, _id: -1 });
parkingSpaceSchema.index({ hostId: 1, status: 1, createdAt: -1 });

export default mongoose.model('ParkingSpace', parkingSpaceSchema);
