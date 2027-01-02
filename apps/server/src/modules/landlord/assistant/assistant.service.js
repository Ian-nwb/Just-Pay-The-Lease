import Property from '../../../shared/models/property.model.js';
import Unit from '../../../shared/models/unit.model.js';
import Lease from '../../../shared/models/lease.model.js';
import Payment from '../../../shared/models/payment.model.js';
import Expense from '../../../shared/models/expense.model.js';
import Ticket from '../../../shared/models/ticket.model.js';
import UtilityBill from '../../../shared/models/utilityBill.model.js';
import StayBookingRequest from '../../../shared/models/stayBookingRequest.model.js';
import { LandInquiry, LandLease, LandParcel, LandSite } from '../../../shared/models/land.model.js';
import { propertyToday } from '../../../shared/utils/propertyDatePolicy.js';

export const SUGGESTED_QUESTIONS = [
  'How many tenants do I have?',
  'List all tenant names',
  'How much will I gain this month?',
  'Who hasn’t paid rent yet?',
  'Which units are vacant?',
  'How many open maintenance tickets?',
  'Any expiring leases soon?',
  'Show my Quick Stays bookings',
  'What are my utility bills this month?',
];

const peso = (n) => `₱${Math.round(Number(n || 0)).toLocaleString('en-PH')}`;
const wantsList = (q) => /\b(list|names?|who|sino|show|display|everyone|all|directory)\b/i.test(q);
const wantsAll = (q) => /\b(all|every|lahat|complete|full)\b/i.test(q);
const itemLimit = (q, fallback = 10) => (wantsAll(q) ? 50 : fallback);
const fullName = (user, fallback = 'Tenant') => (
  user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || fallback : fallback
);

const MONTHS = [
  ['january', 'jan', 'enero'],
  ['february', 'feb', 'pebrero'],
  ['march', 'mar', 'marso'],
  ['april', 'apr', 'abril'],
  ['may', 'mayo'],
  ['june', 'jun', 'hunyo'],
  ['july', 'jul', 'hulyo'],
  ['august', 'aug', 'agosto'],
  ['september', 'sep', 'sept', 'setyembre'],
  ['october', 'oct', 'oktubre'],
  ['november', 'nov', 'nobyembre'],
  ['december', 'dec', 'disyembre'],
];

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Parse a target YYYY-MM month from the question, defaulting to the current Manila month. */
function parseTargetMonth(q, today) {
  const [curYear, curMonth] = today.split('-').map(Number);
  const lower = q.toLowerCase();

  if (/\b(last month|nakaraang buwan)\b/.test(lower)) {
    const d = new Date(Date.UTC(curYear, curMonth - 2, 1));
    return formatMonthWindow(d.getUTCFullYear(), d.getUTCMonth() + 1);
  }
  if (/\b(next month|susunod na buwan)\b/.test(lower)) {
    const d = new Date(Date.UTC(curYear, curMonth, 1));
    return formatMonthWindow(d.getUTCFullYear(), d.getUTCMonth() + 1);
  }

  const yearMatch = lower.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : curYear;
  for (let i = 0; i < MONTHS.length; i += 1) {
    if (MONTHS[i].some((m) => new RegExp(`\\b${m}\\b`, 'i').test(lower))) {
      return formatMonthWindow(year, i + 1);
    }
  }
  return formatMonthWindow(curYear, curMonth);
}

function formatMonthWindow(year, month) {
  const mm = String(month).padStart(2, '0');
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  return {
    year,
    month,
    key: `${year}-${mm}`,
    label: `${MONTH_NAMES[month - 1]} ${year}`,
    start,
    end,
  };
}

const GENERIC_PROP_WORDS = new Set([
  'suites', 'suite', 'tower', 'towers', 'residences', 'residence', 'heights',
  'condo', 'condominium', 'apartments', 'apartment', 'building', 'bldg',
  'plaza', 'manor', 'court', 'place', 'homes', 'home', 'village', 'park',
  'gardens', 'garden', 'terrace', 'view', 'point', 'center', 'centre', 'the',
]);

const TENANT_NAME_STOPWORDS = new Set([
  'will', 'may', 'bill', 'bills', 'rent', 'unit', 'units', 'paid', 'pay',
  'due', 'all', 'who', 'how', 'much', 'list', 'open', 'land', 'stay', 'stays',
  'this', 'that', 'for', 'from', 'with', 'the', 'and', 'are', 'has', 'have',
  'not', 'yet', 'last', 'next', 'month', 'year', 'living', 'live', 'lives',
  'tenant', 'tenants', 'vacant', 'occupied', 'ticket', 'tickets', 'lease',
  'leases', 'water', 'electric', 'gas', 'internet', 'gain', 'earn', 'income',
  'profit', 'expense', 'expenses', 'summary', 'report', 'status', 'property',
  'properties', 'overdue', 'unpaid', 'pending', 'active', 'soon', 'show',
  'tell', 'about', 'what', 'which', 'where', 'when', 'sino', 'ilan', 'magkano',
  'nakatira', 'nasa', 'bayad', 'gastos', 'kita', 'bakante',
]);

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Match a specific property name mentioned in the question (full name first, then distinctive core name). */
function matchProperty(q, properties) {
  const lower = q.toLowerCase();
  const sorted = [...properties].sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));

  // 1. Exact full property name substring
  const exact = sorted.find((p) => p.name && lower.includes(p.name.toLowerCase()));
  if (exact) return exact;

  // 2. Distinctive core name (e.g. "bayview" for "Bayview Suites", "alta vista" for "Alta Vista Tower")
  for (const p of sorted) {
    if (!p.name) continue;
    const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 3 && !GENERIC_PROP_WORDS.has(w));
    if (!words.length) continue;
    const core = words.join(' ');
    if (core.length >= 3 && new RegExp(`\\b${escapeRegex(core)}\\b`, 'i').test(lower)) {
      return p;
    }
  }
  return null;
}

/** Match a specific unit mentioned in the question (e.g. "Unit 101", "room 101", "in 101"). */
function matchUnit(q, units) {
  const lower = q.toLowerCase();
  const sorted = [...units].sort((a, b) => (b.label?.length || 0) - (a.label?.length || 0));

  for (const u of sorted) {
    if (!u.label) continue;
    const label = u.label.trim().toLowerCase();
    if (new RegExp(`\\b${escapeRegex(label)}\\b`, 'i').test(lower)) return u;

    const code = label.replace(/^(unit|room|rm|apt|apartment|suite|lot|#)\s*/i, '').trim();
    if (code && code !== label && new RegExp(`\\b(?:unit|room|rm|apt|suite|in|sa|for|of|#)\\s*${escapeRegex(code)}\\b`, 'i').test(lower)) {
      return u;
    }
  }
  return null;
}

/** Match a specific tenant mentioned by full name or distinctive first/last name. */
function matchTenantUnit(q, units) {
  const lower = q.toLowerCase();
  const occupied = units.filter((u) => u.tenant);

  // 1. Full name match first
  for (const u of occupied) {
    const name = fullName(u.tenant, '').toLowerCase();
    if (name.length >= 4 && new RegExp(`\\b${escapeRegex(name)}\\b`, 'i').test(lower)) {
      return u;
    }
  }

  // 2. Distinctive first or last name (>= 3 chars, not a common/domain word)
  const matches = [];
  for (const u of occupied) {
    const parts = [u.tenant.firstName, u.tenant.lastName]
      .map((s) => String(s || '').trim().toLowerCase())
      .filter((s) => s.length >= 3 && !TENANT_NAME_STOPWORDS.has(s));
    if (parts.some((p) => new RegExp(`\\b${escapeRegex(p)}\\b`, 'i').test(lower))) {
      matches.push(u);
    }
  }
  return matches.length === 1 ? matches[0] : null;
}

/** Determine which read-only DB intent best fits the question (English + Taglish). */
export function detectIntent(question = '') {
  const q = String(question || '').trim().toLowerCase();
  if (!q) return null;

  // Unpaid / overdue rent (must come before paid_rent)
  if (/(unpaid|overdue|haven.?t paid|hasn.?t paid|not paid|di pa bayad|hindi pa.*bayad|utang|balance|past due|late rent|delinquent)/.test(q)) {
    return 'unpaid_rent';
  }
  // Paid rent / recent payments
  if (/(who paid|paid rent|paid tenant|sino.*bayad|nakabayad|already paid|recent payment|list.*payment|\bpayments?\b)/.test(q)) {
    return 'paid_rent';
  }
  // Expenses (when asking specifically about expenses, not net income/gain)
  if (/(expense|gastos|spent|spending)/.test(q) && !/(gain|earn|income|profit|revenue|kita|kikitain|net|rent)/.test(q)) {
    return 'expenses';
  }
  // Monthly income / gain / profit / earnings / expenses
  if (/(gain|earn|income|profit|revenue|kita|kikitain|collect|magkano|how much.*(make|get|expect|rent|month)|expense|gastos)/.test(q)) {
    return 'monthly_income';
  }
  // Tenant count / list / residents / "who is living in ..."
  if (/(how many|ilan|count|list|total|who|sino|names?|show).*(tenant|resident|renter|occupant|nakatira)|(tenant|resident|renter|occupant)s?\b|who('?s|\s+is|\s+are)?\s+(living|staying|renting|occupying|in|at)\b|who\s+(lives|rents|stays|occupies)\b|sino\s*(ang\s*)?(nakatira|nasa|umookupa)|may\s+nakatira\s+ba/.test(q)) {
    return 'tenants';
  }
  // Vacant / occupied / all units
  if (/(vacant|available|empty|bakante|unoccupied|occupancy|occupied|how many units|ilan.*unit|\bunits?\b|\brooms?\b)/.test(q)) {
    return 'vacant_units';
  }
  // Maintenance tickets
  if (/(ticket|repair|maintenance|issue|broken|sira|fix|technician|leak|plumbing)/.test(q)) {
    return 'tickets';
  }
  // Quick Stays / bookings / guests
  if (/(stay|guest|booking|check.?in|weekend|airbnb|transient)/.test(q)) {
    return 'stays_and_bookings';
  }
  // Utility bills
  if (/(water|electric|kuryente|tubig|internet|utility|utilities|bill)/.test(q)) {
    return 'utility_bills';
  }
  // Leases (expiring, expired, or all active)
  if (/(expir|ending|renewal|renew|matatapos|moving out|move out|lease)/.test(q)) {
    return 'expiring_leases';
  }
  // Land portfolio
  if (/(land|parcel|lot|lupa|for sale|sold)/.test(q)) {
    return 'land_summary';
  }
  // Properties list / count
  if (/\b(propert(y|ies)|buildings?)\b/.test(q)) {
    return 'properties';
  }
  // Portfolio overview
  if (/(summary|overview|dashboard|status|report|kamusta|kumusta|portfolio)/.test(q)) {
    return 'portfolio_overview';
  }
  return null;
}

/** Execute a read-only MongoDB query strictly scoped to `landlordId`. */
export async function askLandlordAssistant(landlordId, question) {
  const clean = String(question || '').trim().slice(0, 300);
  if (!clean) {
    return {
      matched: false,
      intent: null,
      title: 'Ask about your portfolio',
      answer: 'Type a question about your tenants, monthly income, unpaid rent, vacant units, tickets, stays, utility bills, or land.',
      metrics: [],
      items: [],
      link: null,
      suggestions: SUGGESTED_QUESTIONS,
    };
  }

  const today = propertyToday();
  const month = parseTargetMonth(clean, today);
  const properties = await Property.find({ landlord: landlordId, isActive: { $ne: false } }).select('_id name').lean();
  const matchedProp = matchProperty(clean, properties);
  const scopedProperties = matchedProp ? [matchedProp] : properties;
  const propertyIds = scopedProperties.map((p) => p._id);
  const propNames = new Map(properties.map((p) => [String(p._id), p.name]));
  const scopeLabel = matchedProp ? matchedProp.name : `${properties.length} ${properties.length === 1 ? 'property' : 'properties'}`;

  // Check if the question targets a specific unit or tenant directly (e.g. "who is living in unit 101?", "did Carlo pay?")
  const scopedUnits = propertyIds.length
    ? await Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false } })
        .populate('tenant', 'firstName lastName email')
        .select('label property status monthlyRent parkingFee tenant')
        .lean()
    : [];
  const matchedUnit = matchUnit(clean, scopedUnits);
  const matchedTenantUnit = matchedUnit ? null : matchTenantUnit(clean, scopedUnits);

  if (matchedUnit && !/(utility|utilities|water|electric|kuryente|tubig|internet|bill)/.test(clean.toLowerCase())) {
    const propName = propNames.get(String(matchedUnit.property)) || 'Property';
    const [unpaidBills, activeLease, openTickets] = await Promise.all([
      Payment.find({ unit: matchedUnit._id, status: { $in: ['pending', 'partially_paid', 'overdue'] } })
        .select('amount paidAmount status dueDate')
        .sort({ dueDate: 1 })
        .lean(),
      Lease.findOne({ unit: matchedUnit._id, status: { $in: ['active', 'renewal_pending'] } })
        .select('leaseEnd status')
        .lean(),
      Ticket.countDocuments({ unit: matchedUnit._id, status: { $in: ['submitted', 'acknowledged', 'in_progress'] } }),
    ]);
    const unpaidBalance = unpaidBills.reduce((s, p) => s + Math.max(0, Number(p.amount || 0) - Number(p.paidAmount || 0)), 0);
    const tenantName = matchedUnit.tenant ? fullName(matchedUnit.tenant) : null;
    const isOccupied = matchedUnit.status === 'occupied' && Boolean(tenantName);

    const items = [];
    if (tenantName) items.push({ label: 'Tenant', value: tenantName });
    if (matchedUnit.tenant?.email) items.push({ label: 'Email', value: matchedUnit.tenant.email });
    if (activeLease?.leaseEnd) {
      items.push({
        label: 'Lease ends',
        value: new Date(activeLease.leaseEnd).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }),
      });
    }
    if (openTickets > 0) items.push({ label: 'Open tickets', value: String(openTickets) });

    return {
      matched: true,
      intent: 'unit_lookup',
      title: `${propName} — ${matchedUnit.label}`,
      answer: isOccupied
        ? `${tenantName} is living in ${matchedUnit.label} (${propName}). Monthly rent is ${peso(matchedUnit.monthlyRent)}${unpaidBalance > 0 ? `, with ${peso(unpaidBalance)} currently unpaid` : ', and rent is up to date'}.`
        : `${matchedUnit.label} (${propName}) is currently ${matchedUnit.status || 'vacant'} at ${peso(matchedUnit.monthlyRent)}/mo.`,
      metrics: [
        { label: 'Status', value: isOccupied ? 'Occupied' : (matchedUnit.status || 'Vacant') },
        { label: 'Monthly rent', value: peso(matchedUnit.monthlyRent) },
        ...(isOccupied ? [{ label: 'Unpaid balance', value: peso(unpaidBalance) }] : []),
      ],
      items,
      link: { label: isOccupied ? 'Open Tenants' : 'Open Properties', path: isOccupied ? '/dashboard-tenants' : '/dashboard-properties' },
      suggestions: ['List all tenant names', 'Who hasn’t paid rent yet?', 'Which units are vacant?'],
    };
  }

  if (matchedTenantUnit) {
    const tenantName = fullName(matchedTenantUnit.tenant);
    const propName = propNames.get(String(matchedTenantUnit.property)) || 'Property';
    const [unpaidBills, paidThisMonth, activeLease, openTickets] = await Promise.all([
      Payment.find({ tenant: matchedTenantUnit.tenant._id, property: matchedTenantUnit.property, status: { $in: ['pending', 'partially_paid', 'overdue'] } })
        .select('amount paidAmount status dueDate')
        .lean(),
      Payment.find({
        tenant: matchedTenantUnit.tenant._id,
        property: matchedTenantUnit.property,
        dueDate: { $gte: month.start, $lt: month.end },
        status: { $in: ['paid', 'partially_paid'] },
      }).select('amount paidAmount status').lean(),
      Lease.findOne({ tenant: matchedTenantUnit.tenant._id, unit: matchedTenantUnit._id, status: { $in: ['active', 'renewal_pending'] } })
        .select('leaseEnd')
        .lean(),
      Ticket.countDocuments({ unit: matchedTenantUnit._id, status: { $in: ['submitted', 'acknowledged', 'in_progress'] } }),
    ]);
    const unpaidBalance = unpaidBills.reduce((s, p) => s + Math.max(0, Number(p.amount || 0) - Number(p.paidAmount || 0)), 0);
    const paidAmount = paidThisMonth.reduce((s, p) => s + (p.status === 'paid' ? Number(p.amount || 0) : Number(p.paidAmount || 0)), 0);

    const items = [
      { label: 'Unit', value: `${propName} · ${matchedTenantUnit.label}` },
      ...(matchedTenantUnit.tenant.email ? [{ label: 'Email', value: matchedTenantUnit.tenant.email }] : []),
      ...(activeLease?.leaseEnd ? [{ label: 'Lease ends', value: new Date(activeLease.leaseEnd).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) }] : []),
      { label: 'Open tickets', value: String(openTickets) },
    ];

    return {
      matched: true,
      intent: 'tenant_lookup',
      title: tenantName,
      answer: `${tenantName} lives in ${matchedTenantUnit.label} (${propName}) at ${peso(matchedTenantUnit.monthlyRent)}/mo. ${unpaidBalance > 0 ? `Unpaid balance: ${peso(unpaidBalance)}.` : 'No unpaid balance.'}${paidAmount > 0 ? ` Paid ${peso(paidAmount)} for ${month.label}.` : ''}`,
      metrics: [
        { label: 'Monthly rent', value: peso(matchedTenantUnit.monthlyRent) },
        { label: 'Unpaid balance', value: peso(unpaidBalance) },
        { label: `Paid (${month.label})`, value: peso(paidAmount) },
      ],
      items,
      link: { label: 'Open Tenants', path: '/dashboard-tenants' },
      suggestions: ['Who hasn’t paid rent yet?', 'List all tenant names'],
    };
  }

  const intent = detectIntent(clean);
  if (!intent) {
    return {
      matched: false,
      intent: null,
      title: 'I didn’t recognize that question',
      answer: 'I can look up live numbers for your tenants, specific units or residents, monthly income, unpaid rent, vacant units, maintenance tickets, Quick Stays, utility bills, expiring leases, and land. Try one of these:',
      metrics: [],
      items: [],
      link: null,
      suggestions: SUGGESTED_QUESTIONS,
    };
  }

  if (intent === 'tenants') {
    const units = await Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false }, status: 'occupied', tenant: { $ne: null } })
      .populate('tenant', 'firstName lastName email')
      .select('label property tenant monthlyRent')
      .lean();
    const count = units.length;
    const listNames = wantsList(clean) || Boolean(matchedProp);

    let items;
    if (listNames) {
      const sorted = [...units].sort((a, b) => {
        const pa = propNames.get(String(a.property)) || '';
        const pb = propNames.get(String(b.property)) || '';
        return pa.localeCompare(pb) || String(a.label || '').localeCompare(String(b.label || ''));
      });
      items = sorted.slice(0, itemLimit(clean, 15)).map((u) => {
        const propName = propNames.get(String(u.property)) || 'Property';
        return {
          label: fullName(u.tenant),
          value: matchedProp ? u.label : `${propName} · ${u.label}`,
        };
      });
    } else {
      const byProp = new Map();
      for (const u of units) {
        const name = propNames.get(String(u.property)) || 'Property';
        byProp.set(name, (byProp.get(name) || 0) + 1);
      }
      items = [...byProp.entries()].slice(0, itemLimit(clean, 10)).map(([name, c]) => ({
        label: name,
        value: `${c} ${c === 1 ? 'tenant' : 'tenants'}`,
      }));
    }

    return {
      matched: true,
      intent,
      title: `Active tenants (${scopeLabel})`,
      answer: count === 0
        ? `You currently have 0 active tenants${matchedProp ? ` in ${matchedProp.name}` : ''}.`
        : `You have ${count} active ${count === 1 ? 'tenant' : 'tenants'} across ${scopeLabel}.`,
      metrics: [
        { label: 'Active tenants', value: String(count) },
        { label: 'Properties', value: String(scopedProperties.length) },
      ],
      items,
      link: { label: 'Open Tenants', path: '/dashboard-tenants' },
      suggestions: listNames
        ? ['Who hasn’t paid rent yet?', 'How much will I gain this month?', 'Which units are vacant?']
        : ['List all tenant names', 'Who hasn’t paid rent yet?', 'Which units are vacant?'],
    };
  }

  if (intent === 'paid_rent') {
    const payments = await Payment.find({
      property: { $in: propertyIds },
      dueDate: { $gte: month.start, $lt: month.end },
      status: { $in: ['paid', 'partially_paid'] },
    })
      .populate('tenant', 'firstName lastName')
      .populate('unit', 'label')
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    const rows = payments.map((p) => {
      const paid = p.status === 'paid' ? Number(p.amount || 0) : Number(p.paidAmount || 0);
      const unitLabel = p.unit?.label ? ` (${p.unit.label})` : '';
      return {
        label: `${fullName(p.tenant)}${unitLabel}`,
        value: `${peso(paid)}${p.status === 'partially_paid' ? ' · Partial' : ''}`,
        paid,
      };
    }).filter((r) => r.paid > 0);

    const totalCollected = rows.reduce((s, r) => s + r.paid, 0);

    return {
      matched: true,
      intent,
      title: `Payments collected — ${month.label}`,
      answer: rows.length === 0
        ? `No rent payments have been recorded for ${month.label}${matchedProp ? ` in ${matchedProp.name}` : ''}.`
        : `${rows.length} ${rows.length === 1 ? 'payment' : 'payments'} collected totaling ${peso(totalCollected)} for ${month.label}.`,
      metrics: [
        { label: 'Total collected', value: peso(totalCollected) },
        { label: 'Payments', value: String(rows.length) },
      ],
      items: rows.slice(0, itemLimit(clean, 12)).map(({ label, value }) => ({ label, value })),
      link: { label: 'Open Rent Roll', path: '/dashboard-rentroll' },
      suggestions: ['Who hasn’t paid rent yet?', 'How much will I gain this month?'],
    };
  }

  if (intent === 'expenses') {
    const expenses = await Expense.find({
      landlord: landlordId,
      spentOn: { $gte: `${month.key}-01`, $lte: `${month.key}-31` },
    })
      .select('description category amount spentOn')
      .sort({ spentOn: -1 })
      .limit(100)
      .lean();

    const total = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    return {
      matched: true,
      intent,
      title: `Expenses — ${month.label}`,
      answer: expenses.length === 0
        ? `No expenses recorded for ${month.label}.`
        : `${expenses.length} ${expenses.length === 1 ? 'expense' : 'expenses'} totaling ${peso(total)} for ${month.label}.`,
      metrics: [
        { label: 'Total expenses', value: peso(total) },
        { label: 'Entries', value: String(expenses.length) },
      ],
      items: expenses.slice(0, itemLimit(clean, 12)).map((e) => ({
        label: e.description || e.category || 'Expense',
        value: `${peso(e.amount)}${e.category ? ` · ${e.category}` : ''}`,
      })),
      link: { label: 'Open Rent Roll', path: '/dashboard-rentroll' },
      suggestions: ['How much will I gain this month?', 'What are my utility bills this month?'],
    };
  }

  if (intent === 'monthly_income') {
    const [payments, expenses, activeUnits, stayBookings] = await Promise.all([
      Payment.find({
        property: { $in: propertyIds },
        dueDate: { $gte: month.start, $lt: month.end },
        status: { $ne: 'draft' },
      }).select('amount paidAmount status').lean(),
      Expense.find({
        landlord: landlordId,
        spentOn: { $gte: `${month.key}-01`, $lte: `${month.key}-31` },
      }).select('amount category').lean(),
      Unit.find({
        property: { $in: propertyIds },
        isActive: { $ne: false },
        status: 'occupied',
      }).select('monthlyRent parkingFee').lean(),
      StayBookingRequest.find({
        hostId: landlordId,
        status: 'approved',
        checkIn: { $gte: month.start, $lt: month.end },
      }).select('totalPrice').lean(),
    ]);

    const billedTotal = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const leaseBaseline = activeUnits.reduce((s, u) => s + Number(u.monthlyRent || 0) + Number(u.parkingFee || 0), 0);
    const expectedRent = billedTotal > 0 ? billedTotal : leaseBaseline;
    const collected = payments.reduce((s, p) => s + (p.status === 'paid' ? Number(p.amount || 0) : Number(p.paidAmount || 0)), 0);
    const remaining = Math.max(0, billedTotal > 0 ? billedTotal - collected : expectedRent - collected);
    const stayIncome = stayBookings.reduce((s, b) => s + Number(b.totalPrice || 0), 0);
    const totalExpenses = matchedProp ? 0 : expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const estimatedNet = expectedRent + stayIncome - totalExpenses;

    const metrics = [
      { label: 'Expected rent', value: peso(expectedRent) },
      { label: 'Collected so far', value: peso(collected) },
      { label: 'Still unpaid', value: peso(remaining) },
      { label: 'Est. net gain', value: peso(estimatedNet) },
    ];
    const items = [];
    if (stayIncome > 0) items.push({ label: 'Approved Quick Stays', value: peso(stayIncome) });
    if (totalExpenses > 0) items.push({ label: 'Recorded expenses', value: `-${peso(totalExpenses)}` });
    if (billedTotal === 0 && leaseBaseline > 0) {
      items.push({ label: 'Note', value: 'Estimated from occupied units (no bills posted yet)' });
    }

    return {
      matched: true,
      intent,
      title: `Projected income — ${month.label}`,
      answer: `For ${month.label}${matchedProp ? ` (${matchedProp.name})` : ''}, expected rent is ${peso(expectedRent)} (${peso(collected)} collected, ${peso(remaining)} remaining)${totalExpenses > 0 ? ` minus ${peso(totalExpenses)} in expenses` : ''}${stayIncome > 0 ? ` plus ${peso(stayIncome)} from Quick Stays` : ''}, for an estimated net gain of ${peso(estimatedNet)}.`,
      metrics,
      items,
      link: { label: 'Open Rent Roll', path: '/dashboard-rentroll' },
      suggestions: ['Who hasn’t paid rent yet?', 'How many tenants do I have?', 'What are my utility bills this month?'],
    };
  }

  if (intent === 'unpaid_rent') {
    const onlyOverdue = /\boverdue\b/i.test(clean) && !/\bunpaid\b/i.test(clean);
    const unpaid = await Payment.find({
      property: { $in: propertyIds },
      status: onlyOverdue ? 'overdue' : { $in: ['pending', 'partially_paid', 'overdue'] },
    })
      .populate('tenant', 'firstName lastName')
      .populate('unit', 'label')
      .sort({ dueDate: 1 })
      .limit(100)
      .lean();

    const rows = unpaid.map((p) => {
      const balance = Math.max(0, Number(p.amount || 0) - Number(p.paidAmount || 0));
      const tenantName = fullName(p.tenant);
      const unitLabel = p.unit?.label ? ` (${p.unit.label})` : '';
      return {
        label: `${tenantName}${unitLabel}`,
        value: `${peso(balance)}${p.status === 'overdue' ? ' · Overdue' : ''}`,
        balance,
        overdue: p.status === 'overdue',
      };
    }).filter((r) => r.balance > 0);

    const totalUnpaid = rows.reduce((s, r) => s + r.balance, 0);
    const overdueCount = rows.filter((r) => r.overdue).length;

    return {
      matched: true,
      intent,
      title: `${onlyOverdue ? 'Overdue' : 'Unpaid'} rent (${scopeLabel})`,
      answer: rows.length === 0
        ? `Everyone is caught up! There are no ${onlyOverdue ? 'overdue' : 'unpaid'} rent bills${matchedProp ? ` in ${matchedProp.name}` : ''}.`
        : `${rows.length} ${onlyOverdue ? 'overdue' : 'unpaid'} ${rows.length === 1 ? 'bill' : 'bills'} totaling ${peso(totalUnpaid)}${!onlyOverdue && overdueCount ? ` (${overdueCount} overdue)` : ''}.`,
      metrics: [
        { label: onlyOverdue ? 'Total overdue' : 'Total unpaid', value: peso(totalUnpaid) },
        { label: onlyOverdue ? 'Overdue bills' : 'Unpaid bills', value: String(rows.length) },
        ...(!onlyOverdue ? [{ label: 'Overdue', value: String(overdueCount) }] : []),
      ],
      items: rows.slice(0, itemLimit(clean, 12)).map(({ label, value }) => ({ label, value })),
      link: { label: 'Open Rent Roll', path: '/dashboard-rentroll' },
      suggestions: ['Who paid rent this month?', 'How much will I gain this month?', 'Which units are vacant?'],
    };
  }

  if (intent === 'vacant_units') {
    const showOccupied = /\b(occupied|rented|taken)\b/i.test(clean) && !/\b(vacant|available|empty|bakante|unoccupied)\b/i.test(clean);
    const showAllUnits = !showOccupied && wantsList(clean) && /\bunits?\b/i.test(clean) && !/\b(vacant|available|empty|bakante|unoccupied)\b/i.test(clean);

    const units = await Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false } })
      .populate('tenant', 'firstName lastName')
      .select('label property status monthlyRent tenant')
      .lean();
    const vacant = units.filter((u) => u.status === 'vacant');
    const occupied = units.filter((u) => u.status === 'occupied');
    const rate = units.length ? Math.round((occupied.length / units.length) * 100) : 0;

    let items;
    if (showOccupied) {
      items = occupied.slice(0, itemLimit(clean, 15)).map((u) => ({
        label: `${propNames.get(String(u.property)) || 'Property'} — ${u.label}`,
        value: `${fullName(u.tenant)} · ${peso(u.monthlyRent)}/mo`,
      }));
    } else if (showAllUnits) {
      items = units.slice(0, itemLimit(clean, 15)).map((u) => ({
        label: `${propNames.get(String(u.property)) || 'Property'} — ${u.label}`,
        value: `${u.status} · ${peso(u.monthlyRent)}/mo`,
      }));
    } else {
      items = vacant.slice(0, itemLimit(clean, 12)).map((u) => ({
        label: `${propNames.get(String(u.property)) || 'Property'} — ${u.label}`,
        value: `${peso(u.monthlyRent)}/mo`,
      }));
    }

    return {
      matched: true,
      intent,
      title: `Unit occupancy (${scopeLabel})`,
      answer: units.length === 0
        ? `You haven’t added any units yet${matchedProp ? ` in ${matchedProp.name}` : ''}.`
        : `${vacant.length} of ${units.length} units are vacant (${rate}% occupied).`,
      metrics: [
        { label: 'Vacant', value: String(vacant.length) },
        { label: 'Occupied', value: String(occupied.length) },
        { label: 'Occupancy', value: `${rate}%` },
      ],
      items,
      link: { label: 'Open Properties', path: '/dashboard-properties' },
      suggestions: ['List all tenant names', 'How much will I gain this month?'],
    };
  }

  if (intent === 'tickets') {
    const unitDocs = await Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false } }).select('_id').lean();
    const unitIds = unitDocs.map((u) => u._id);
    const onlyUrgent = /\b(urgent|high|emergency|critical)\b/i.test(clean);
    const open = await Ticket.find({
      unit: { $in: unitIds },
      status: { $in: ['submitted', 'acknowledged', 'in_progress'] },
      ...(onlyUrgent ? { priority: { $in: ['high', 'emergency'] } } : {}),
    })
      .select('title priority status unit')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const urgent = open.filter((t) => t.priority === 'emergency' || t.priority === 'high').length;

    return {
      matched: true,
      intent,
      title: `${onlyUrgent ? 'Urgent' : 'Open'} maintenance tickets (${scopeLabel})`,
      answer: open.length === 0
        ? `No ${onlyUrgent ? 'urgent ' : ''}open maintenance tickets right now${matchedProp ? ` in ${matchedProp.name}` : ''}.`
        : `You have ${open.length} ${onlyUrgent ? 'urgent ' : ''}open ${open.length === 1 ? 'ticket' : 'tickets'}${!onlyUrgent && urgent ? ` (${urgent} high/emergency priority)` : ''}.`,
      metrics: [
        { label: onlyUrgent ? 'Urgent tickets' : 'Open tickets', value: String(open.length) },
        ...(!onlyUrgent ? [{ label: 'High / Emergency', value: String(urgent) }] : []),
      ],
      items: open.slice(0, itemLimit(clean, 10)).map((t) => ({
        label: t.title,
        value: `${t.priority} · ${t.status.replace('_', ' ')}`,
      })),
      link: { label: 'Open Tickets', path: '/dashboard-tickets' },
      suggestions: ['Which units are vacant?', 'Who hasn’t paid rent yet?'],
    };
  }

  if (intent === 'stays_and_bookings') {
    const now = new Date();
    const [pending, upcoming] = await Promise.all([
      StayBookingRequest.find({ hostId: landlordId, status: 'pending' })
        .populate('stayId', 'title')
        .populate('tenantId', 'firstName lastName')
        .sort({ checkIn: 1 })
        .limit(50)
        .lean(),
      StayBookingRequest.find({ hostId: landlordId, status: 'approved', checkOut: { $gte: now } })
        .populate('stayId', 'title')
        .populate('tenantId', 'firstName lastName')
        .sort({ checkIn: 1 })
        .limit(50)
        .lean(),
    ]);
    const upcomingRevenue = upcoming.reduce((s, b) => s + Number(b.totalPrice || 0), 0);

    return {
      matched: true,
      intent,
      title: 'Quick Stays & bookings',
      answer: `You have ${pending.length} pending booking ${pending.length === 1 ? 'request' : 'requests'} and ${upcoming.length} active or upcoming approved ${upcoming.length === 1 ? 'stay' : 'stays'} (${peso(upcomingRevenue)}).`,
      metrics: [
        { label: 'Pending requests', value: String(pending.length) },
        { label: 'Upcoming stays', value: String(upcoming.length) },
        { label: 'Upcoming total', value: peso(upcomingRevenue) },
      ],
      items: [...pending, ...upcoming].slice(0, itemLimit(clean, 10)).map((b) => {
        const guest = b.tenantId ? fullName(b.tenantId, '') : '';
        return {
          label: `${b.stayId?.title || 'Quick Stay'}${guest ? ` · ${guest}` : ''}`,
          value: `${b.status} · ${b.nights}n · ${peso(b.totalPrice)}`,
        };
      }),
      link: { label: 'Open Quick Stays', path: '/stays' },
      suggestions: ['How much will I gain this month?', 'How many open maintenance tickets?'],
    };
  }

  if (intent === 'utility_bills') {
    const filter = { landlord: landlordId, status: { $ne: 'void' }, periodKey: month.key };
    if (matchedProp) filter.property = matchedProp._id;
    const typeMatch = clean.match(/\b(water|tubig|electricity|electric|kuryente|gas|internet)\b/i);
    if (typeMatch) {
      const t = typeMatch[1].toLowerCase();
      if (t === 'electric' || t === 'kuryente') filter.utilityType = 'electricity';
      else if (t === 'tubig') filter.utilityType = 'water';
      else filter.utilityType = t;
    }
    const bills = await UtilityBill.find(filter).select('property utilityType totalAmount status').lean();
    const total = bills.reduce((s, b) => s + Number(b.totalAmount || 0), 0);

    return {
      matched: true,
      intent,
      title: `Utility bills — ${month.label}`,
      answer: bills.length === 0
        ? `No utility bills recorded for ${month.label}${matchedProp ? ` in ${matchedProp.name}` : ''}.`
        : `${bills.length} utility ${bills.length === 1 ? 'bill' : 'bills'} totaling ${peso(total)} for ${month.label}.`,
      metrics: [
        { label: 'Bills', value: String(bills.length) },
        { label: 'Total amount', value: peso(total) },
      ],
      items: bills.slice(0, itemLimit(clean, 10)).map((b) => ({
        label: `${propNames.get(String(b.property)) || 'Property'} · ${b.utilityType}`,
        value: `${peso(b.totalAmount)} (${b.status})`,
      })),
      link: { label: 'Open Utility Bills', path: '/dashboard-utility-bills' },
      suggestions: ['How much will I gain this month?', 'Who hasn’t paid rent yet?'],
    };
  }

  if (intent === 'expiring_leases') {
    const now = new Date();
    const expiringOnly = /\b(expir|ending|renewal|renew|matatapos|soon)\b/i.test(clean);
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const leases = await Lease.find({
      landlord: landlordId,
      property: { $in: propertyIds },
      status: { $in: ['active', 'renewal_pending'] },
      ...(expiringOnly ? { leaseEnd: { $gte: now, $lte: in60Days } } : {}),
    })
      .populate('tenant', 'firstName lastName')
      .populate('unit', 'label')
      .sort({ leaseEnd: 1 })
      .limit(100)
      .lean();

    return {
      matched: true,
      intent,
      title: expiringOnly ? 'Leases expiring within 60 days' : `Active leases (${scopeLabel})`,
      answer: leases.length === 0
        ? (expiringOnly ? 'No leases are expiring within the next 60 days.' : `No active leases found${matchedProp ? ` in ${matchedProp.name}` : ''}.`)
        : expiringOnly
          ? `${leases.length} ${leases.length === 1 ? 'lease expires' : 'leases expire'} within the next 60 days.`
          : `You have ${leases.length} active ${leases.length === 1 ? 'lease' : 'leases'}${matchedProp ? ` in ${matchedProp.name}` : ''}.`,
      metrics: [{ label: expiringOnly ? 'Expiring (60d)' : 'Active leases', value: String(leases.length) }],
      items: leases.slice(0, itemLimit(clean, 12)).map((l) => ({
        label: `${fullName(l.tenant)}${l.unit?.label ? ` (${l.unit.label})` : ''}`,
        value: l.leaseEnd
          ? new Date(l.leaseEnd).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
          : l.status,
      })),
      link: { label: 'Open Leases', path: '/dashboard-leases' },
      suggestions: ['List all tenant names', 'Which units are vacant?'],
    };
  }

  if (intent === 'land_summary') {
    const [sites, parcels, activeLeases, openInquiries] = await Promise.all([
      LandSite.find({ owner: landlordId, status: 'active' }).select('name city areaSqm').lean(),
      LandParcel.find({ owner: landlordId, status: 'active' }).select('label areaSqm soldAt listing.published listing.listingType').lean(),
      LandLease.countDocuments({ owner: landlordId, occupiedUntil: { $gte: new Date() } }),
      LandInquiry.countDocuments({ owner: landlordId, stage: { $nin: ['won', 'lost'] } }),
    ]);
    const soldCount = parcels.filter((p) => p.soldAt).length;
    const listedCount = parcels.filter((p) => !p.soldAt && p.listing?.published).length;

    const items = parcels.length > 0
      ? parcels.slice(0, itemLimit(clean, 10)).map((p) => ({
          label: p.label,
          value: `${p.areaSqm ? `${p.areaSqm} sqm · ` : ''}${p.soldAt ? 'Sold' : p.listing?.published ? 'Listed' : 'Unlisted'}`,
        }))
      : sites.slice(0, itemLimit(clean, 10)).map((s) => ({
          label: s.name,
          value: `${s.city}${s.areaSqm ? ` · ${s.areaSqm} sqm` : ''}`,
        }));

    return {
      matched: true,
      intent,
      title: 'Land portfolio summary',
      answer: `You have ${sites.length} active land ${sites.length === 1 ? 'site' : 'sites'}, ${parcels.length} ${parcels.length === 1 ? 'parcel' : 'parcels'} (${listedCount} listed publicly, ${soldCount} sold, ${activeLeases} leased), and ${openInquiries} open ${openInquiries === 1 ? 'inquiry' : 'inquiries'}.`,
      metrics: [
        { label: 'Sites', value: String(sites.length) },
        { label: 'Parcels', value: String(parcels.length) },
        { label: 'Listed / Sold', value: `${listedCount} / ${soldCount}` },
        { label: 'Open inquiries', value: String(openInquiries) },
      ],
      items,
      link: { label: 'Open Land', path: '/dashboard-land' },
      suggestions: ['How much will I gain this month?', 'List all tenant names'],
    };
  }

  if (intent === 'properties') {
    const units = await Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false } })
      .select('property status')
      .lean();
    const statsByProp = new Map(scopedProperties.map((p) => [String(p._id), { name: p.name, total: 0, occupied: 0 }]));
    for (const u of units) {
      const entry = statsByProp.get(String(u.property));
      if (!entry) continue;
      entry.total += 1;
      if (u.status === 'occupied') entry.occupied += 1;
    }

    return {
      matched: true,
      intent,
      title: `Properties (${scopedProperties.length})`,
      answer: scopedProperties.length === 0
        ? 'You haven’t added any properties yet.'
        : `You have ${scopedProperties.length} active ${scopedProperties.length === 1 ? 'property' : 'properties'} with ${units.length} total ${units.length === 1 ? 'unit' : 'units'}.`,
      metrics: [
        { label: 'Properties', value: String(scopedProperties.length) },
        { label: 'Total units', value: String(units.length) },
      ],
      items: [...statsByProp.values()].slice(0, itemLimit(clean, 15)).map((p) => ({
        label: p.name,
        value: `${p.occupied}/${p.total} occupied`,
      })),
      link: { label: 'Open Properties', path: '/dashboard-properties' },
      suggestions: ['List all tenant names', 'Which units are vacant?', 'How much will I gain this month?'],
    };
  }

  // portfolio_overview
  const [units, unpaid] = await Promise.all([
    Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false } }).select('_id status monthlyRent parkingFee').lean(),
    Payment.find({ property: { $in: propertyIds }, status: { $in: ['pending', 'partially_paid', 'overdue'] } }).select('amount paidAmount').lean(),
  ]);
  const openTickets = await Ticket.countDocuments({ unit: { $in: units.map((u) => u._id) }, status: { $in: ['submitted', 'acknowledged', 'in_progress'] } });
  const occupied = units.filter((u) => u.status === 'occupied');
  const expectedMonthly = occupied.reduce((s, u) => s + Number(u.monthlyRent || 0) + Number(u.parkingFee || 0), 0);
  const unpaidTotal = unpaid.reduce((s, p) => s + Math.max(0, Number(p.amount || 0) - Number(p.paidAmount || 0)), 0);

  return {
    matched: true,
    intent: 'portfolio_overview',
    title: 'Portfolio snapshot',
    answer: `Across ${properties.length} ${properties.length === 1 ? 'property' : 'properties'}, ${occupied.length}/${units.length} units are occupied (${peso(expectedMonthly)}/mo expected rent), ${peso(unpaidTotal)} is unpaid, and ${openTickets} maintenance ${openTickets === 1 ? 'ticket is' : 'tickets are'} open.`,
    metrics: [
      { label: 'Occupied units', value: `${occupied.length}/${units.length}` },
      { label: 'Monthly rent', value: peso(expectedMonthly) },
      { label: 'Unpaid balance', value: peso(unpaidTotal) },
      { label: 'Open tickets', value: String(openTickets) },
    ],
    items: [],
    link: { label: 'Open Dashboard', path: '/dashboard' },
    suggestions: ['How much will I gain this month?', 'Who hasn’t paid rent yet?', 'Which units are vacant?'],
  };
}
