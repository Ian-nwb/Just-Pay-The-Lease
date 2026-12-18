/**
 * Demo land portfolio: four sites, ten parcels, six companies and eight leases, with
 * bills, payments (paid, partly paid, overdue and refunded), permits, three public listings,
 * six inquiries and two company logins (password Password123!). Dates are relative to today. All names, titles and numbers are made up.
 * seed-full.js adds it to the demo landlord. To add it to an existing demo database:
 *   SEED_DEMO_CONFIRM=1 node scripts/seed-land.js --execute [landlord email]
 * Add --replace to first delete the demo landlord's land records and start again.
 */
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import User from '../src/shared/models/user.model.js';
import { BusinessAccess, BusinessTenant, CompanyLease, LandBill, LandDocument, LandInquiry, LandLease, LandParcel, LandPaymentProof, LandPermit, LandSite } from '../src/shared/models/land.model.js';
import * as land from '../src/modules/landlord/land/land.service.js';
import * as billing from '../src/modules/landlord/land/landBilling.service.js';
import { submitProof, reviewProof } from '../src/modules/landlord/land/landProofs.service.js';
import { addNote, createInquiry, receiveInquiry, updateInquiry } from '../src/modules/landlord/land/landInquiries.service.js';
import { saveListing } from '../src/modules/landlord/land/landListings.service.js';
import { createPermit } from '../src/modules/landlord/land/landPermits.service.js';
import { addCalendarDays, addCalendarMonths, propertyToday } from '../src/shared/utils/propertyDatePolicy.js';

const DEMO_EMAIL = 'landlord@jptl.dev';
const COMPANY_EMAILS = ['company@jptl.dev', 'company2@jptl.dev'];

export async function seedLand(owner) {
  if (await LandSite.exists({ owner })) throw new Error('This landlord already has land records.');
  const monthsAgo = (months, dayOffset = 0) => addCalendarDays(addCalendarMonths(propertyToday(), -months), dayOffset);

  const site = async (body, parcels) => {
    const created = await land.createSite(owner, body);
    const ids = [];
    for (const [label, areaSqm, notes = ''] of parcels) ids.push((await land.createParcel(owner, created.id, { label, areaSqm, notes })).id);
    return ids;
  };
  const [cornerA, cornerB, cornerC] = await site({
    name: 'Calamba Crossing', address: 'National Highway, Barangay Real', city: 'Calamba City', province: 'Laguna', areaSqm: 8500,
    titleNumber: 'SAMPLE-TCT-001', taxDeclarationNumber: 'SAMPLE-TD-001', zoning: 'commercial', roadFrontageM: 96,
    utilities: { power: true, water: true, drainage: true, internet: true }, latitude: 14.2006, longitude: 121.1566,
  }, [['Parcel A (corner)', 2200], ['Parcel B', 1800], ['Parcel C', 2500, 'Rear lot with a shared access road']]);
  const [yard1, yard2] = await site({
    name: 'Mabalacat Logistics Yard', address: 'MacArthur Highway, Barangay Dau', city: 'Mabalacat City', province: 'Pampanga', areaSqm: 24000,
    titleNumber: 'SAMPLE-TCT-002', zoning: 'industrial', roadFrontageM: 140,
    utilities: { power: true, water: true, drainage: false, internet: false }, latitude: 15.1780, longitude: 120.5870,
  }, [['Yard 1', 12000], ['Yard 2', 9000]]);
  const [lipa1, lipa2] = await site({
    name: 'Lipa Corner Lots', address: 'Ayala Highway, Barangay Balintawak', city: 'Lipa City', province: 'Batangas', areaSqm: 2400,
    titleNumber: 'SAMPLE-TCT-003', zoning: 'mixed_use', roadFrontageM: 48,
    utilities: { power: true, water: true, drainage: true, internet: true }, latitude: 13.9560, longitude: 121.1630,
  }, [['Lot 1', 1200], ['Lot 2', 1200]]);

  const [plaza1, plaza2, plaza3] = await site({
    name: 'Iloilo Gateway Plaza', address: 'Diversion Road, Barangay San Rafael', city: 'Iloilo City', province: 'Iloilo', areaSqm: 5200,
    titleNumber: 'SAMPLE-TCT-004', taxDeclarationNumber: 'SAMPLE-TD-004', zoning: 'commercial', roadFrontageM: 72,
    utilities: { power: true, water: true, drainage: true, internet: true }, latitude: 10.7130, longitude: 122.5510,
  }, [['Pad 1', 1500], ['Pad 2', 2000], ['Pad 3', 1700, 'Back of the lot, no road frontage']]);

  const company = async (body) => (await land.createBusiness(owner, body)).id;
  const burger = await company({ legalName: 'Manok Republik Foods Inc.', tradeName: 'Manok Republik', industry: 'Quick-service restaurant', contactName: 'Aileen Robles', contactEmail: 'sites@manokrepublik.example', contactPhone: '09170000001' });
  const fuel = await company({ legalName: 'Bagong Daan Fuels Corporation', tradeName: 'Bagong Daan Fuels', industry: 'Fuel station', contactName: 'Victor Sison', contactEmail: 'leasing@bagongdaan.example', contactPhone: '09170000002' });
  const cargo = await company({ legalName: 'Luntian Cargo Logistics Inc.', tradeName: 'Luntian Cargo', industry: 'Logistics', contactName: 'Marites Uy', contactEmail: 'property@luntiancargo.example', contactPhone: '09170000003' });
  const coffee = await company({ legalName: 'Kape Alon Holdings OPC', tradeName: 'Kape Alon', industry: 'Coffee shop franchise', contactName: 'Jonas Lim', contactEmail: 'jonas@kapealon.example', contactPhone: '09170000004' });
  const pharmacy = await company({ legalName: 'Lakas Botika Corporation', tradeName: 'Lakas Botika', industry: 'Pharmacy', contactName: 'Teresa Gomez', contactEmail: 'stores@lakasbotika.example', contactPhone: '09170000005' });
  const bank = await company({ legalName: 'Tiwala Rural Bank Inc.', tradeName: 'Tiwala Bank', industry: 'Banking', contactName: 'Ramon Javier', contactEmail: 'branches@tiwalabank.example', contactPhone: '09170000006' });

  const taxes = { vatPercent: 12, withholdingPercent: 5 };
  const lease = async (parcelId, businessId, body) => (await land.createLease(owner, { parcelId, businessId, billingFrom: monthsAgo(6), ...taxes, ...body })).id;
  const fuelLease = await lease(cornerA, fuel, { startDate: monthsAgo(46), termMonths: 180, rentBasis: 'per_sqm', rentRate: 95, billingFrequency: 'quarterly', escalationPercent: 5, rentFreeMonths: 6, depositAmount: 1254000, renewalYears: 10, permittedUse: 'Fuel station and convenience store' });
  const burgerLease = await lease(cornerB, burger, { startDate: monthsAgo(116, -8), termMonths: 120, rentBasis: 'fixed', rentRate: 120000, escalationPercent: 5, depositAmount: 360000, renewalYears: 5, renewalNoticeDays: 90, permittedUse: 'Drive-through restaurant' });
  const cargoLease = await lease(yard1, cargo, { startDate: monthsAgo(23, 10), termMonths: 120, rentBasis: 'per_sqm', rentRate: 32, escalationPercent: 10, escalationEveryMonths: 24, rentFreeMonths: 3, depositAmount: 1152000, renewalYears: 5, permittedUse: 'Container yard and warehouse' });
  const coffeeLease = await lease(lipa1, coffee, { startDate: monthsAgo(-1), termMonths: 60, rentBasis: 'per_sqm', rentRate: 110, escalationPercent: 5, rentFreeMonths: 2, depositAmount: 396000, permittedUse: 'Coffee shop with parking' });
  await lease(cornerC, cargo, { startDate: monthsAgo(40), termMonths: 24, rentBasis: 'fixed', rentRate: 85000, escalationPercent: 0, permittedUse: 'Temporary truck parking' });
  const pharmacyLease = await lease(plaza1, pharmacy, { startDate: monthsAgo(14, -5), termMonths: 120, rentBasis: 'fixed', rentRate: 98000, escalationPercent: 4, depositAmount: 294000, renewalYears: 5, permittedUse: 'Pharmacy' });
  const bankLease = await lease(plaza2, bank, { startDate: monthsAgo(5, 12), termMonths: 180, rentBasis: 'per_sqm', rentRate: 75, billingFrequency: 'yearly', escalationPercent: 5, depositAmount: 450000, renewalYears: 10, permittedUse: 'Bank branch with parking' });
  const endedLease = await lease(yard2, cargo, { startDate: monthsAgo(8, -4), termMonths: 36, rentBasis: 'per_sqm', rentRate: 30, billingFrequency: 'quarterly', escalationPercent: 5, depositAmount: 810000, permittedUse: 'Truck terminal' });

  // Pay every bill that is due, except the newest ones a demo should show as unpaid.
  await billing.syncBills(owner);
  const today = propertyToday();
  const due = (await billing.listBills(owner)).filter((bill) => bill.dueDate <= today);
  const newest = (leaseId) => due.find((bill) => bill.leaseId === leaseId)?.id;
  const overdue = newest(burgerLease);
  const partlyPaid = newest(pharmacyLease);
  for (const [i, bill] of due.entries()) {
    if (bill.id === overdue) continue;
    const late = addCalendarDays(bill.dueDate, i % 4);
    await billing.addPayment(owner, bill.id, {
      amount: bill.id === partlyPaid ? Math.round(bill.amountDue / 2) : bill.amountDue,
      paidOn: late > today ? today : late,
      method: i % 3 === 0 ? 'check' : 'bank_transfer',
      reference: `SAMPLE-${1001 + i}`,
    });
    if (bill.id !== partlyPaid && i % 4 !== 1) await billing.setInvoice(owner, bill.id, { number: `SAMPLE-SI-${2001 + i}`, date: bill.dueDate });
    if (bill.id !== partlyPaid && i % 3 !== 1) await billing.setCertificate(owner, bill.id, { received: true });
  }

  // Ended last week with all unused rent given back; the refund and deposit are still to be paid.
  await land.terminateLease(owner, endedLease, { lastDay: addCalendarDays(today, -7), reason: 'The company moved its trucks to Yard 1', refundPercent: 100 });

  // Company logins, with one payment waiting for review and one that was not accepted.
  const logins = [];
  for (const [i, [firstName, lastName, businessId]] of [['Aileen', 'Robles', burger], ['Teresa', 'Gomez', pharmacy]].entries()) {
    const user = await User.create({ firstName, lastName, email: COMPANY_EMAILS[i], password: 'Password123!', role: 'business', landlord: owner, onboardingCompleted: true });
    await BusinessAccess.create({ owner, business: businessId, user: user._id });
    logins.push(user._id);
  }
  const proof = async (userId, billId, amount, reference) => submitProof(userId, await LandBill.findById(billId).lean(), { amount, paidOn: today, method: 'bank_transfer', reference });
  await proof(logins[0], overdue, 50000, 'SAMPLE-TRF-9001');
  const rejected = await proof(logins[1], partlyPaid, 10000, 'SAMPLE-TRF-9002');
  await reviewProof(owner, rejected.id, { accept: false, reason: 'The reference number is not on our bank statement' });

  const permit = (leaseId, type, issuedOn, expiresOn, reference = '') => createPermit(owner, leaseId, { type, issuedOn, expiresOn, reference });
  await permit(fuelLease, 'ecc', monthsAgo(45), null, 'SAMPLE-ECC-01');
  await permit(fuelLease, 'fire_safety', monthsAgo(11), monthsAgo(-1), 'SAMPLE-FSIC-01');
  await permit(burgerLease, 'business_permit', monthsAgo(13), monthsAgo(1), 'SAMPLE-BP-01');
  await permit(burgerLease, 'insurance', monthsAgo(4), monthsAgo(-8), 'SAMPLE-INS-01');
  await permit(cargoLease, 'business_permit', monthsAgo(9), monthsAgo(-3), 'SAMPLE-BP-02');
  await permit(coffeeLease, 'building_permit');
  await permit(coffeeLease, 'locational_clearance');
  await permit(pharmacyLease, 'business_permit', monthsAgo(5), monthsAgo(-7), 'SAMPLE-BP-03');
  await permit(bankLease, 'occupancy_permit', monthsAgo(4), null, 'SAMPLE-OP-01');

  // Parcels open for lease, and the companies asking about them at each stage.
  const publish = (parcelId, body) => saveListing(owner, parcelId, { published: true, ...body });
  await publish(yard2, { headline: '9,000 sqm industrial yard on MacArthur Highway', askingRate: 30, description: 'Flat, fenced yard suited to trucks, containers or a warehouse. Power and water are at the gate.\n\nMinimum lease of 3 years. Rent-free time for construction can be discussed.' });
  await publish(lipa2, { headline: '1,200 sqm corner lot along Ayala Highway, Lipa', askingRate: 115, description: 'Corner lot next to an upcoming coffee shop. Good for a drive-through, clinic or small store.' });
  await publish(plaza3, { headline: '1,700 sqm commercial lot in Iloilo City', showAddress: false, description: 'Rear lot inside a commercial plaza with a bank and a pharmacy. Shared entrance and parking.' });

  const yard = await LandParcel.findById(yard2).lean();
  await receiveInquiry(yard, { companyName: 'Bilis Padala Express', contactName: 'Noel Aquino', email: 'noel@bilispadala.example', phone: '09170000011', intendedUse: 'Parcel sorting hub', message: 'We need about 8,000 sqm for 20 trucks. Can we visit next week?' });
  const inquiry = async (parcelId, body, changes, note) => {
    const { id } = await createInquiry(owner, { parcelId, ...body });
    if (changes) await updateInquiry(owner, id, changes);
    if (note) await addNote(owner, id, { text: note });
  };
  await inquiry(lipa2, { companyName: 'Tapa Tayo Franchise Group', contactName: 'Grace Mendoza', email: 'grace@tapatayo.example', intendedUse: 'Drive-through restaurant' });
  await inquiry(lipa2, { companyName: 'Ngiting Maganda Dental', contactName: 'Paolo Ramos', phone: '09170000012', intendedUse: 'Dental clinic' }, { stage: 'contacted' }, 'Asked for the zoning certificate. Sending it on Monday.');
  await inquiry(plaza3, { companyName: 'Sariwang Gulay Mart', contactName: 'Liza Tan', email: 'liza@sariwanggulay.example', intendedUse: 'Grocery' }, { stage: 'visit', visitOn: addCalendarDays(today, 5) }, 'Meet at the bank entrance, 10 AM.');
  await inquiry(yard2, { companyName: 'Haligi Builders Supply', contactName: 'Dennis Ocampo', email: 'dennis@haligi.example', phone: '09170000013', intendedUse: 'Construction supply yard' }, { stage: 'offer', offer: { rentRate: 28, termMonths: 60, startDate: monthsAgo(-2), escalationPercent: 5, rentFreeMonths: 2, depositAmount: 756000 } }, 'They asked for 2 rent-free months to build an office.');
  await inquiry(plaza3, { companyName: 'Lakbay Car Rental', contactName: 'Ivy Salazar', email: 'ivy@lakbay.example', intendedUse: 'Car rental' }, { stage: 'lost', lostReason: 'Needed road frontage' });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv.includes('--execute') || process.env.SEED_DEMO_CONFIRM !== '1') {
    console.log('Dry run. Set SEED_DEMO_CONFIRM=1 and pass --execute to write demo land data.');
    process.exit(0);
  }
  await import('dotenv/config');
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const email = process.argv.slice(2).find((arg) => arg.includes('@')) || DEMO_EMAIL;
    if (process.env.NODE_ENV === 'production') throw new Error('Demo data is never added in production.');
    const landlord = await User.findOne({ email, role: 'landlord' });
    if (!landlord) throw new Error(`No landlord account for ${email}.`);
    if (process.argv.includes('--replace')) {
      if (email !== DEMO_EMAIL) throw new Error(`--replace only works for ${DEMO_EMAIL}.`);
      const companyUsers = await User.distinct('_id', { email: { $in: COMPANY_EMAILS }, role: 'business', landlord: landlord._id });
      await CompanyLease.deleteMany({ user: { $in: companyUsers } });
      await User.deleteMany({ email: { $in: COMPANY_EMAILS }, role: 'business', landlord: landlord._id });
      for (const Model of [LandDocument, LandInquiry, LandPaymentProof, BusinessAccess, LandBill, LandPermit, LandLease, LandParcel, LandSite, BusinessTenant]) await Model.deleteMany({ owner: landlord._id });
    }
    await seedLand(landlord._id);
    console.log(`Demo land portfolio added to ${email}.`);
  } finally {
    await mongoose.disconnect();
  }
}
