import mongoose from 'mongoose';

export const EXPENSE_CATEGORIES = ['repairs', 'utilities', 'salaries', 'supplies', 'taxes', 'insurance', 'other'];

/** Money a landlord spent running the business. Only the landlord sees these. */
const expenseSchema = new mongoose.Schema({
  landlord: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  description: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, enum: EXPENSE_CATEGORIES, default: 'other' },
  amount: { type: Number, required: true, min: 0.01, max: 1000000000 },
  // A calendar date (YYYY-MM-DD), kept as text so no timezone can move it to another month.
  spentOn: { type: String, required: true },
}, { timestamps: true });

expenseSchema.index({ landlord: 1, spentOn: -1 });
export default mongoose.model('Expense', expenseSchema);
