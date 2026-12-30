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
  'How much will I gain this month?',
  'Who hasn’t paid rent yet?',
  'Which units are vacant?',
  'How many open maintenance tickets?',
  'Any expiring leases soon?',
  'Show my Quick Stays bookings',
  'What are my utility bills this month?',
];

const peso = (n) => `₱${Math.round(Number(n || 0)).toLocaleString('en-PH')}`;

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

/** Match a specific property name mentioned in the question, if any. */
function matchProperty(q, properties) {
  const lower = q.toLowerCase();
  const sorted = [...properties].sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));
  return sorted.find((p) => p.name && lower.includes(p.name.toLowerCase())) || null;
}

/** Determine which read-only DB intent best fits the question (English + Taglish). */
export function detectIntent(question = '') {
  const q = String(question || '').trim().toLowerCase();
  if (!q) return null;

  // Unpaid / overdue rent
  if (/(unpaid|overdue|haven.?t paid|hasn.?t paid|not paid|di pa bayad|hindi pa.*bayad|utang|balance|past due|late rent|delinquent)/.test(q)) {
    return 'unpaid_rent';
  }
  // Monthly income / gain / profit / earnings / expenses
  if (/(gain|earn|income|profit|revenue|kita|kikitain|collect|magkano|how much.*(make|get|expect|rent|month)|expense|gastos)/.test(q)) {
    return 'monthly_income';
  }
  // Tenant count / residents
  if (/(how many|ilan|count|list|total).*(tenant|resident|renter|occupant|nakatira)|(tenant|resident)s?\b/.test(q)) {
    return 'tenants';
  }
  // Vacant units / occupancy
  if (/(vacant|available|empty|bakante|unoccupied|occupancy|how many units|ilan.*unit|units)/.test(q)) {
    return 'vacant_units';
  }
  // Maintenance tickets
  if (/(ticket|repair|maintenance|issue|broken|sira|fix|technician)/.test(q)) {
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
  // Expiring leases
  if (/(expir|ending|renewal|renew|matatapos|lease)/.test(q)) {
    return 'expiring_leases';
  }
  // Land portfolio
  if (/(land|parcel|lot|lupa|for sale|sold)/.test(q)) {
    return 'land_summary';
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

  const intent = detectIntent(clean);
  if (!intent) {
    return {
      matched: false,
      intent: null,
      title: 'I didn’t recognize that question',
      answer: 'I can look up live numbers for your tenants, monthly income, unpaid rent, vacant units, maintenance tickets, Quick Stays, utility bills, expiring leases, and land. Try one of these:',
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

  if (intent === 'tenants') {
    const units = await Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false }, status: 'occupied', tenant: { $ne: null } })
      .populate('tenant', 'firstName lastName email')
      .select('label property tenant monthlyRent')
      .lean();
    const byProp = new Map();
    for (const u of units) {
      const name = propNames.get(String(u.property)) || 'Property';
      byProp.set(name, (byProp.get(name) || 0) + 1);
    }
    const count = units.length;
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
      items: [...byProp.entries()].slice(0, 8).map(([name, c]) => ({
        label: name,
        value: `${c} ${c === 1 ? 'tenant' : 'tenants'}`,
      })),
      link: { label: 'Open Tenants', path: '/dashboard-tenants' },
      suggestions: ['How much will I gain this month?', 'Who hasn’t paid rent yet?', 'Which units are vacant?'],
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
    const unpaid = await Payment.find({
      property: { $in: propertyIds },
      status: { $in: ['pending', 'partially_paid', 'overdue'] },
    })
      .populate('tenant', 'firstName lastName')
      .populate('unit', 'label')
      .sort({ dueDate: 1 })
      .limit(50)
      .lean();

    const rows = unpaid.map((p) => {
      const balance = Math.max(0, Number(p.amount || 0) - Number(p.paidAmount || 0));
      const tenantName = p.tenant ? `${p.tenant.firstName || ''} ${p.tenant.lastName || ''}`.trim() : 'Tenant';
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
      title: `Unpaid rent (${scopeLabel})`,
      answer: rows.length === 0
        ? `Everyone is caught up! There are no unpaid rent bills${matchedProp ? ` in ${matchedProp.name}` : ''}.`
        : `${rows.length} unpaid ${rows.length === 1 ? 'bill' : 'bills'} totaling ${peso(totalUnpaid)}${overdueCount ? ` (${overdueCount} overdue)` : ''}.`,
      metrics: [
        { label: 'Total unpaid', value: peso(totalUnpaid) },
        { label: 'Unpaid bills', value: String(rows.length) },
        { label: 'Overdue', value: String(overdueCount) },
      ],
      items: rows.slice(0, 8).map(({ label, value }) => ({ label, value })),
      link: { label: 'Open Rent Roll', path: '/dashboard-rentroll' },
      suggestions: ['How much will I gain this month?', 'Which units are vacant?'],
    };
  }

  if (intent === 'vacant_units') {
    const units = await Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false } })
      .select('label property status monthlyRent')
      .lean();
    const vacant = units.filter((u) => u.status === 'vacant');
    const occupied = units.filter((u) => u.status === 'occupied');
    const rate = units.length ? Math.round((occupied.length / units.length) * 100) : 0;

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
      items: vacant.slice(0, 8).map((u) => ({
        label: `${propNames.get(String(u.property)) || 'Property'} — ${u.label}`,
        value: `${peso(u.monthlyRent)}/mo`,
      })),
      link: { label: 'Open Properties', path: '/dashboard-properties' },
      suggestions: ['How many tenants do I have?', 'How much will I gain this month?'],
    };
  }

  if (intent === 'tickets') {
    const unitDocs = await Unit.find({ property: { $in: propertyIds }, isActive: { $ne: false } }).select('_id').lean();
    const unitIds = unitDocs.map((u) => u._id);
    const open = await Ticket.find({
      unit: { $in: unitIds },
      status: { $in: ['submitted', 'acknowledged', 'in_progress'] },
    })
      .select('title priority status unit')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const urgent = open.filter((t) => t.priority === 'emergency' || t.priority === 'high').length;

    return {
      matched: true,
      intent,
      title: `Open maintenance tickets (${scopeLabel})`,
      answer: open.length === 0
        ? `No open maintenance tickets right now${matchedProp ? ` in ${matchedProp.name}` : ''}.`
        : `You have ${open.length} open ${open.length === 1 ? 'ticket' : 'tickets'}${urgent ? ` (${urgent} high/emergency priority)` : ''}.`,
      metrics: [
        { label: 'Open tickets', value: String(open.length) },
        { label: 'High / Emergency', value: String(urgent) },
      ],
      items: open.slice(0, 6).map((t) => ({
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
        .sort({ checkIn: 1 })
        .limit(20)
        .lean(),
      StayBookingRequest.find({ hostId: landlordId, status: 'approved', checkOut: { $gte: now } })
        .populate('stayId', 'title')
        .sort({ checkIn: 1 })
        .limit(20)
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
      items: [...pending, ...upcoming].slice(0, 6).map((b) => ({
        label: b.stayId?.title || 'Quick Stay',
        value: `${b.status} · ${b.nights}n · ${peso(b.totalPrice)}`,
      })),
      link: { label: 'Open Quick Stays', path: '/stays' },
      suggestions: ['How much will I gain this month?', 'How many open maintenance tickets?'],
    };
  }

  if (intent === 'utility_bills') {
    const filter = { landlord: landlordId, status: { $ne: 'void' }, periodKey: month.key };
    if (matchedProp) filter.property = matchedProp._id;
    const typeMatch = clean.match(/\b(water|electricity|electric|gas|internet)\b/i);
    if (typeMatch) {
      const t = typeMatch[1].toLowerCase();
      filter.utilityType = t === 'electric' ? 'electricity' : t;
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
      items: bills.slice(0, 8).map((b) => ({
        label: `${propNames.get(String(b.property)) || 'Property'} · ${b.utilityType}`,
        value: `${peso(b.totalAmount)} (${b.status})`,
      })),
      link: { label: 'Open Utility Bills', path: '/dashboard-utility-bills' },
      suggestions: ['How much will I gain this month?', 'Who hasn’t paid rent yet?'],
    };
  }

  if (intent === 'expiring_leases') {
    const now = new Date();
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const expiring = await Lease.find({
      landlord: landlordId,
      property: { $in: propertyIds },
      status: { $in: ['active', 'renewal_pending'] },
      leaseEnd: { $gte: now, $lte: in60Days },
    })
      .populate('tenant', 'firstName lastName')
      .populate('unit', 'label')
      .sort({ leaseEnd: 1 })
      .limit(20)
      .lean();

    return {
      matched: true,
      intent,
      title: 'Leases expiring within 60 days',
      answer: expiring.length === 0
        ? 'No leases are expiring within the next 60 days.'
        : `${expiring.length} ${expiring.length === 1 ? 'lease expires' : 'leases expire'} within the next 60 days.`,
      metrics: [{ label: 'Expiring (60d)', value: String(expiring.length) }],
      items: expiring.slice(0, 8).map((l) => ({
        label: `${l.tenant ? `${l.tenant.firstName} ${l.tenant.lastName}`.trim() : 'Tenant'}${l.unit?.label ? ` (${l.unit.label})` : ''}`,
        value: new Date(l.leaseEnd).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }),
      })),
      link: { label: 'Open Leases', path: '/dashboard-leases' },
      suggestions: ['How many tenants do I have?', 'Which units are vacant?'],
    };
  }

  if (intent === 'land_summary') {
    const [sites, parcels, activeLeases, openInquiries] = await Promise.all([
      LandSite.countDocuments({ owner: landlordId, status: 'active' }),
      LandParcel.find({ owner: landlordId, status: 'active' }).select('soldAt listing.published listing.listingType').lean(),
      LandLease.countDocuments({ owner: landlordId, occupiedUntil: { $gte: new Date() } }),
      LandInquiry.countDocuments({ owner: landlordId, stage: { $nin: ['won', 'lost'] } }),
    ]);
    const soldCount = parcels.filter((p) => p.soldAt).length;
    const listedCount = parcels.filter((p) => !p.soldAt && p.listing?.published).length;

    return {
      matched: true,
      intent,
      title: 'Land portfolio summary',
      answer: `You have ${sites} active land ${sites === 1 ? 'site' : 'sites'}, ${parcels.length} ${parcels.length === 1 ? 'parcel' : 'parcels'} (${listedCount} listed publicly, ${soldCount} sold, ${activeLeases} leased), and ${openInquiries} open ${openInquiries === 1 ? 'inquiry' : 'inquiries'}.`,
      metrics: [
        { label: 'Sites', value: String(sites) },
        { label: 'Parcels', value: String(parcels.length) },
        { label: 'Listed / Sold', value: `${listedCount} / ${soldCount}` },
        { label: 'Open inquiries', value: String(openInquiries) },
      ],
      items: [],
      link: { label: 'Open Land', path: '/dashboard-land' },
      suggestions: ['How much will I gain this month?', 'How many tenants do I have?'],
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
