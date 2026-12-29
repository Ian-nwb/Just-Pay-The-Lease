import nodemailer from 'nodemailer';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '465', 10);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (user && pass) {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false,
      },
    });
  } else {
    // In-memory / console test fallback
    transporter = nodemailer.createTransport({
      streamTransport: true,
      newline: 'unix',
      buffer: true,
    });
  }

  return transporter;
}

/**
 * Welcomes a resident with their sign-in details. Leave `password` out when they already have one.
 */
export async function sendTenantWelcomeEmail({ email, name, landlordName = 'Your Landlord', propertyName = 'your community', password = null }) {
  const clientUrl = ((process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).replace(/\/$/, '');
  const from = process.env.SMTP_FROM || '"JPTL Property Management" <noreply@jptl.com>';
  const subject = 'Welcome to JPTL — Your Tenant Portal Account Credentials';
  if (process.env.NODE_ENV !== 'test' && (!process.env.SMTP_USER || !process.env.SMTP_PASS)) {
    return { success: false, error: 'Email delivery is not configured. Set SMTP_USER and SMTP_PASS before approving tenant access.' };
  }

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #1e3a8a, #3b82f6); padding: 24px; text-align: center; color: #ffffff;">
        <h1 style="margin: 0; font-size: 24px; letter-spacing: -0.5px;">Welcome to JPTL Portal</h1>
        <p style="margin: 6px 0 0 0; opacity: 0.9; font-size: 14px;">Your digital resident experience is ready</p>
      </div>
      <div style="padding: 24px;">
        <p>Hello <strong>${name || 'Resident'}</strong>,</p>
        <p>${landlordName} has created your resident account for <strong>${propertyName}</strong>.</p>
        
        <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 18px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #0f172a; font-size: 16px;">🔑 Your Login Credentials:</h3>
          <p style="margin: 6px 0;"><strong>Portal Login URL:</strong> <a href="${clientUrl}/login" style="color: #2563eb;">${clientUrl}/login</a></p>
          <p style="margin: 6px 0;"><strong>Username / Email:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${email}</code></p>
          ${password
    ? `<p style="margin: 6px 0;"><strong>Temporary Password:</strong> <code style="background: #fef08a; color: #854d0e; padding: 2px 6px; border-radius: 4px; font-weight: bold;">${password}</code></p>`
    : '<p style="margin: 6px 0;">Use the JPTL password you already have. If you don’t know it, choose <strong>Forgot password</strong> on the sign-in page.</p>'}
        </div>

        ${password ? `<div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 12px 16px; margin: 20px 0; border-radius: 0 8px 8px 0;">
          <p style="margin: 0; color: #991b1b; font-weight: bold;">⚠️ Security Notice:</p>
          <p style="margin: 4px 0 0 0; color: #b91c1c; font-size: 14px;">
            Please log in and <strong>change your temporary password</strong> in your <em>Tenant Settings</em> tab to protect your personal account and payment methods.
          </p>
        </div>` : ''}

        <p style="color: #64748b; font-size: 13px; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
          If you did not expect this invitation or have questions, please reach out to your property management office.
        </p>
      </div>
    </div>
  `;

  try {
    const client = getTransporter();
    const info = await client.sendMail({
      from,
      to: email,
      subject,
      html,
    });
    if (process.env.NODE_ENV !== 'test') {
      console.log(`📧 [Nodemailer] Welcome email sent to ${email} (MessageId: ${info.messageId})`);
    }
    return { success: true, messageId: info.messageId };
  } catch (err) {
    console.error(`⚠️ [Nodemailer] Failed to send welcome email to ${email}:`, err.message);
    return { success: false, error: err.message };
  }
}

/** Send a staff invitation with a temporary password. */
export async function sendStaffInviteEmail({ email, name, landlordName, password }) {
  const clientUrl = ((process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).replace(/\/$/, '');
  if (process.env.NODE_ENV !== 'test' && (!process.env.SMTP_USER || !process.env.SMTP_PASS)) {
    return { success: false, error: 'Email delivery is not configured. Set SMTP_USER and SMTP_PASS before inviting staff.' };
  }
  const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const safeName = escapeHtml(name || 'Staff member');
  const safeLandlord = escapeHtml(landlordName || 'Your landlord');
  const safeEmail = escapeHtml(email);
  const safePassword = escapeHtml(password);
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;line-height:1.6"><h2>JPTL Staff Account</h2><p>Hello <strong>${safeName}</strong>,</p><p>${safeLandlord} invited you to manage rent roll, maintenance, and resident announcements in JPTL.</p><div style="padding:16px;background:#f1f5f9;border-radius:10px"><p><strong>Sign in:</strong> <a href="${clientUrl}/login">${clientUrl}/login</a></p><p><strong>Email:</strong> ${safeEmail}</p><p><strong>Temporary password:</strong> <code>${safePassword}</code></p></div><p>After signing in, change this temporary password using Forgot Password on the login page.</p><p>Your account only has access to Rent Roll, Maintenance, and Announcements.</p></div>`;
  try {
    const client = getTransporter();
    const info = await client.sendMail({
      from: process.env.SMTP_FROM || '"JPTL Property Management" <noreply@jptl.com>',
      to: email,
      subject: 'Your JPTL staff account invitation',
      html,
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/** Tell a landowner that someone asked about one of their listings. Replies go to the sender. */
export async function sendLandInquiryEmail({ to, name, parcelLabel, companyName, contactName, email, phone, intendedUse, message, intent = 'rent' }) {
  const clientUrl = ((process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).replace(/\/$/, '');
  if (process.env.NODE_ENV !== 'test' && (!process.env.SMTP_USER || !process.env.SMTP_PASS)) {
    return { success: false, error: 'Email delivery is not configured.' };
  }
  const safe = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const isBuy = intent === 'buy';
  const rows = [['Inquiry type', isBuy ? 'Purchase (Buy)' : 'Lease (Rent)'], ['Company / Buyer', companyName], ['Contact', contactName], ['Email', email], ['Phone', phone], ['Planned use', intendedUse], ['Message', message]]
    .filter(([, value]) => value)
    .map(([label, value]) => `<p><strong>${label}:</strong> ${safe(value).replace(/\n/g, '<br>')}</p>`).join('');
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;line-height:1.6"><h2>New ${isBuy ? 'purchase ' : ''}inquiry for ${safe(parcelLabel)}</h2><p>Hello <strong>${safe(name)}</strong>, someone is interested in ${isBuy ? 'buying' : 'leasing'} your land.</p><div style="padding:16px;background:#f1f5f9;border-radius:10px">${rows}</div><p>Reply to this email to answer them, or open <a href="${clientUrl}/dashboard-land">Land in JPTL</a>. JPTL has not checked who they are.</p></div>`;
  try {
    const info = await getTransporter().sendMail({
      from: process.env.SMTP_FROM || '"JPTL Property Management" <noreply@jptl.com>',
      to,
      replyTo: email,
      subject: isBuy ? 'New purchase inquiry for your land' : 'New inquiry for your land',
      html,
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

async function sendHomeEmail({ to, subject, html }) {
  if (process.env.NODE_ENV !== 'test' && (!process.env.SMTP_USER || !process.env.SMTP_PASS)) return { success: false, error: 'Email delivery is not configured.' };
  try {
    await getTransporter().sendMail({
      from: process.env.SMTP_FROM || '"JPTL Property Management" <noreply@jptl.com>', to, subject,
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;line-height:1.6">${html}</div>`,
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}
/** The web app's address: the first one in CLIENT_URL. */
export const siteUrl = () => ((process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).replace(/\/$/, '');
const quote = (message) => `<div style="padding:16px;background:#f1f5f9;border-radius:10px">${escapeHtml(message).replace(/\n/g, '<br>')}</div>`;

/** Tell a landlord that someone asked about a home they listed. They answer in Messages. */
export const sendHomeInquiryEmail = ({ to, name, unitName, renter, phone, message }) => sendHomeEmail({
  to, subject: 'New inquiry for your home',
  html: `<h2>New inquiry for ${escapeHtml(unitName)}</h2><p>Hello <strong>${escapeHtml(name)}</strong>, ${escapeHtml(renter)}${phone ? ` (${escapeHtml(phone)})` : ''} wrote:</p>${quote(message)}<p><a href="${siteUrl()}/dashboard-messages">Answer in JPTL Messages</a>. JPTL has not checked who they are.</p>`,
});

/** Send a landlord's answer to someone without an account. The link opens their conversation. */
export const sendHomeReplyEmail = ({ to, name, headline, from, message, key }) => sendHomeEmail({
  to, subject: 'You have a reply about a home',
  html: `<h2>${escapeHtml(headline)}</h2><p>Hello <strong>${escapeHtml(name)}</strong>, ${escapeHtml(from)} replied:</p>${quote(message)}<p><a href="${siteUrl()}/inquiry/${key}">Open the conversation and reply</a>. The link is private, so don’t share it.</p><p>If you didn’t ask about this home, you can ignore this email.</p>`,
});

/** Invite someone at a company that leases land. `password` is null when they already have an account. */
export async function sendBusinessInviteEmail({ email, name, companyName, landlordName, password = null }) {
  const clientUrl = ((process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).replace(/\/$/, '');
  if (process.env.NODE_ENV !== 'test' && (!process.env.SMTP_USER || !process.env.SMTP_PASS)) {
    return { success: false, error: 'Email delivery is not configured. Set SMTP_USER and SMTP_PASS before inviting companies.' };
  }
  const safe = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const login = password
    ? `<p><strong>Temporary password:</strong> <code>${safe(password)}</code></p>`
    : '<p>Use the JPTL password you already have.</p>';
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;line-height:1.6"><h2>${safe(companyName)} on JPTL</h2><p>Hello <strong>${safe(name)}</strong>,</p><p>${safe(landlordName)} gave you access to the land leases and bills of ${safe(companyName)}.</p><div style="padding:16px;background:#f1f5f9;border-radius:10px"><p><strong>Sign in:</strong> <a href="${clientUrl}/login">${clientUrl}/login</a></p><p><strong>Email:</strong> ${safe(email)}</p>${login}</div>${password ? '<p>After signing in, change this password under Account.</p>' : ''}</div>`;
  try {
    const info = await getTransporter().sendMail({
      from: process.env.SMTP_FROM || '"JPTL Property Management" <noreply@jptl.com>',
      to: email,
      subject: 'Your JPTL company login',
      html,
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Sends broadcast email notifications for new announcements.
 */
export async function sendAnnouncementEmail({ recipients = [], title, content, category = 'General', authorName = 'Property Management' }) {
  const clientUrl = ((process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).replace(/\/$/, '');
  if (!recipients || recipients.length === 0) return;

  const from = process.env.SMTP_FROM || '"JPTL Property Management" <noreply@jptl.com>';
  const subject = `[Announcement: ${category}] ${title}`;

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0f172a, #334155); padding: 20px; text-align: center; color: #ffffff;">
        <span style="background: #3b82f6; padding: 3px 10px; border-radius: 12px; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;">${category}</span>
        <h2 style="margin: 10px 0 0 0; font-size: 20px;">${title}</h2>
        <p style="margin: 4px 0 0 0; opacity: 0.8; font-size: 13px;">Posted by ${authorName}</p>
      </div>
      <div style="padding: 24px;">
        <div style="font-size: 15px; color: #334155; white-space: pre-wrap;">${content}</div>
        <div style="margin-top: 24px; text-align: center;">
          <a href="${clientUrl}/tenant" style="background: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-size: 14px; font-weight: bold; display: inline-block;">View in Tenant Portal</a>
        </div>
      </div>
    </div>
  `;

  try {
    const client = getTransporter();
    const info = await client.sendMail({
      from,
      bcc: recipients,
      subject,
      html,
    });
    if (process.env.NODE_ENV !== 'test') {
      console.log(`📢 [Nodemailer] Announcement broadcasted to ${recipients.length} residents (MessageId: ${info.messageId})`);
    }
    return { success: true, messageId: info.messageId };
  } catch (err) {
    console.error(`⚠️ [Nodemailer] Failed to broadcast announcement email:`, err.message);
    return { success: false, error: err.message };
  }
}
