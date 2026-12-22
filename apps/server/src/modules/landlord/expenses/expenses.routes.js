import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../../../shared/middleware/auth.middleware.js';
import { propertyToday } from '../../../shared/utils/propertyDatePolicy.js';
import UtilityBill from '../../../shared/models/utilityBill.model.js';
import Expense, { EXPENSE_CATEGORIES } from '../../../shared/models/expense.model.js';

const router = Router();
router.use(requireAuth, requireRole('landlord'));

const landlordId = (req) => req.user._id || req.user.id;
const refuse = (res, status, message) => res.status(status).json({ success: false, message });
const handle = (run) => async (req, res) => {
  try { return await run(req, res); } catch (error) { console.error('[Expenses]', error); return refuse(res, 500, 'Something went wrong. Please try again.'); }
};
const format = (e) => ({ id: e._id, description: e.description, category: e.category, amount: e.amount, spentOn: e.spentOn });
const UTILITY = { electricity: 'Electricity', water: 'Water', gas: 'Gas', internet: 'Internet', other: 'Utility' };
/** A posted utility bill counts as an expense: the landlord pays the provider, then bills the tenants for it. */
const formatUtility = (b) => ({ id: b._id, description: [`${UTILITY[b.utilityType]} bill`, b.property?.name].filter(Boolean).join(', '), category: 'utilities', amount: b.totalAmount, spentOn: propertyToday(b.dueDate), fromUtilityBill: true });
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

/** One month's expenses plus the utility bills due that month, newest first, with their total. Defaults to this month in Manila. */
router.get('/', handle(async (req, res) => {
  const month = req.query.month ?? propertyToday().slice(0, 7);
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return refuse(res, 400, 'Month must be in YYYY-MM format.');
  const start = new Date(`${month}-01T00:00:00+08:00`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 32); // a little past the month; the exact Manila month is checked below
  const [expenses, bills] = await Promise.all([
    Expense.find({ landlord: landlordId(req), spentOn: { $gte: `${month}-01`, $lte: `${month}-31` } }).sort({ spentOn: -1, createdAt: -1 }).lean(),
    UtilityBill.find({ landlord: landlordId(req), status: 'posted', dueDate: { $gte: start, $lt: end } }).populate('property', 'name').lean(),
  ]);
  const items = [...expenses.map(format), ...bills.map(formatUtility).filter((item) => item.spentOn.startsWith(month))]
    .sort((a, b) => b.spentOn.localeCompare(a.spentOn));
  const total = Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
  return res.json({ success: true, data: { month, total, items } });
}));

router.post('/', handle(async (req, res) => {
  const description = String(req.body?.description || '').trim();
  const category = String(req.body?.category || 'other');
  const amount = Math.round(Number(req.body?.amount) * 100) / 100;
  const spentOn = String(req.body?.spentOn || '');
  if (!description || description.length > 160) return refuse(res, 400, 'Say what the expense was for, in up to 160 characters.');
  if (!EXPENSE_CATEGORIES.includes(category)) return refuse(res, 400, 'Choose a category from the list.');
  if (!(amount >= 0.01 && amount <= 1000000000)) return refuse(res, 400, 'Enter an amount greater than zero.');
  if (!isDate(spentOn)) return refuse(res, 400, 'Enter a valid date.');
  if (spentOn > propertyToday()) return refuse(res, 400, 'The date can’t be in the future.');
  const expense = await Expense.create({ landlord: landlordId(req), description, category, amount, spentOn });
  return res.status(201).json({ success: true, data: format(expense) });
}));

router.delete('/:id', handle(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return refuse(res, 400, 'Invalid expense.');
  const { deletedCount } = await Expense.deleteOne({ _id: req.params.id, landlord: landlordId(req) });
  return deletedCount ? res.json({ success: true }) : refuse(res, 404, 'Expense not found.');
}));

export default router;
