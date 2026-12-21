import crypto from 'node:crypto';
import User, { COMBINABLE_ROLES, rolesOf } from '../../../shared/models/user.model.js';
import { BusinessAccess, BusinessTenant } from '../../../shared/models/land.model.js';
import { createNotificationForMany } from '../../../shared/services/notification.service.js';
import { sendBusinessInviteEmail } from '../../../shared/utils/mailer.js';
import { LandError, text } from './landInput.js';
import { audit, findOwned } from './landShared.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const formatLogin = (access) => ({
  id: String(access._id),
  businessId: String(access.business),
  name: `${access.user.firstName} ${access.user.lastName}`.trim(),
  email: access.user.email,
});

export const listLogins = async (owner) =>
  (await BusinessAccess.find({ owner }).populate('user', 'firstName lastName email').sort({ createdAt: 1 }).lean()).filter((a) => a.user).map(formatLogin);

/**
 * Give someone at the company a login. An existing company login (for example one another
 * landowner created) is only linked, so one account can follow leases from several owners.
 */
export async function inviteLogin(owner, businessId, body = {}) {
  const business = await findOwned(BusinessTenant, owner, businessId, 'Company');
  const email = text(body.email, 'Email', { required: true, max: 254 }).toLowerCase();
  if (!EMAIL.test(email)) throw new LandError('Enter a valid email.');
  const firstName = text(body.firstName, 'First name', { required: true, max: 80 });
  const lastName = text(body.lastName, 'Last name', { required: true, max: 80 });

  const landlord = await User.findById(owner).select('firstName lastName company').lean();
  let user = await User.findOne({ email });
  // An existing renter, resident or host account gains the company role (one account, several
  // roles). Staff and admin accounts can't.
  if (user && (user.status !== 'active' || !rolesOf(user).every((role) => COMBINABLE_ROLES.includes(role)))) throw new LandError('That email already belongs to another JPTL account. Use a different one.', 409);
  let addedRole = false;
  if (user && !rolesOf(user).includes('business')) {
    user.roles = [...rolesOf(user), 'business'];
    await user.save();
    addedRole = true;
  }
  let password = null;
  if (!user) {
    password = `JPTL-${crypto.randomBytes(8).toString('hex')}7`;
    user = await User.create({ firstName, lastName, email, password, role: 'business', landlord: owner, onboardingCompleted: true }).catch((error) => {
      if (error.code === 11000) throw new LandError('That email was just registered. Try again.', 409);
      throw error;
    });
  }
  let access;
  try {
    access = await BusinessAccess.create({ owner, business: business._id, user: user._id });
  } catch (error) {
    if (error.code === 11000) throw new LandError('This person already has a login for this company.', 409);
    throw error;
  }
  const delivery = await sendBusinessInviteEmail({
    email, password, name: user.firstName, companyName: business.tradeName || business.legalName,
    landlordName: landlord.company || `${landlord.firstName} ${landlord.lastName}`,
  });
  if (!delivery.success) {
    await access.deleteOne();
    if (password) await user.deleteOne();
    else if (addedRole) await User.updateOne({ _id: user._id }, { $pull: { roles: 'business' } });
    throw new LandError(`The login was not created because the invitation email failed: ${delivery.error}`, 502);
  }
  await audit(owner, 'BUSINESS_LOGIN_CREATED', 'BusinessTenant', business._id, email);
  return formatLogin({ ...access.toObject(), user });
}

/** The person keeps their account, but sees nothing from this company any more. */
export async function removeLogin(owner, accessId) {
  const access = await findOwned(BusinessAccess, owner, accessId, 'Login');
  await access.deleteOne();
  await audit(owner, 'BUSINESS_LOGIN_REMOVED', 'BusinessTenant', access.business);
}

/** In-app message to everyone with a login for the company. */
export async function notifyCompany(businessId, message) {
  const users = await BusinessAccess.distinct('user', { business: businessId });
  await createNotificationForMany(users, message);
}
