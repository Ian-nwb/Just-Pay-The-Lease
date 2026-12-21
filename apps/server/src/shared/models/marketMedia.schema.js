import mongoose from 'mongoose';

/** A photo attached to a Market post or Quick Stay. Width and height let the UI frame portrait shots. */
const marketMediaSchema = new mongoose.Schema({
  url: { type: String, required: true },
  publicId: { type: String, default: '' },
  width: { type: Number, default: null },
  height: { type: Number, default: null },
});

export default marketMediaSchema;
