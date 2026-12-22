import mongoose from 'mongoose';

/** Named running numbers, e.g. one receipt series per landlord per year. Incremented atomically. */
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
}, { versionKey: false });

const Counter = mongoose.model('Counter', counterSchema);

/** The next number in a series, starting at 1. Safe under concurrent calls. */
export async function nextInSeries(key) {
  const doc = await Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' }).lean();
  return doc.seq;
}

export default Counter;
