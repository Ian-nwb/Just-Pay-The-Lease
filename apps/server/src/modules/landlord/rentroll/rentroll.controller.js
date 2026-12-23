import { Readable } from 'node:stream';
import * as rentRollService from './rentroll.service.js';
import { getLandlordScopeId } from '../../../shared/utils/landlordScope.js';
import { getStaffPropertyScope } from '../../../shared/utils/staffPropertyScope.js';
import { getLandlordIous, reviewIou } from '../../../shared/services/iou.service.js';

export async function getPaymentIous(req, res) {
  try {
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const data = await getLandlordIous(getLandlordScopeId(req.user), req.params.id, context || {});
    return res.json({ success: true, data });
  } catch (err) { return res.status(err.statusCode || 500).json({ success: false, message: err.message }); }
}

export async function reviewPaymentIou(req, res) {
  try {
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const data = await reviewIou(getLandlordScopeId(req.user), req.params.iouId, req.body, context || {}, req.ip || '');
    return res.json({ success: true, data });
  } catch (err) { return res.status(err.statusCode || 500).json({ success: false, message: err.message }); }
}

export async function getRentRoll(req, res) {
  try {
    const landlordId = getLandlordScopeId(req.user);
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const result = await rentRollService.getRentRoll(landlordId, req.query, context || {});
    return res.status(200).json({
      success: true,
      summary: result.summary,
      count: result.payments.length,
      data: result.payments,
    });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function getRentRollKpi(req, res) {
  try {
    const landlordId = getLandlordScopeId(req.user);
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const summary = req.user.role === 'staff'
      ? (await rentRollService.getRentRoll(landlordId, {}, context || {})).summary
      : await rentRollService.getRentRollKpi(landlordId);
    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function getPaymentById(req, res) {
  try {
    const landlordId = getLandlordScopeId(req.user);
    const { id } = req.params;
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const payment = await rentRollService.getPaymentById(landlordId, id, context || {});
    return res.status(200).json({
      success: true,
      data: payment,
    });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function createPaymentInvoice(req, res) {
  try {
    const landlordId = getLandlordScopeId(req.user);
    const ipAddress = req.ip || req.headers['x-forwarded-for'] || '';
    const payment = await rentRollService.createPaymentInvoice(landlordId, req.body, ipAddress);
    return res.status(201).json({
      success: true,
      message: 'Payment invoice created successfully',
      data: payment,
    });
  } catch (err) {
    const statusCode = err.statusCode || 400;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function markPaymentAsPaid(req, res) {
  try {
    const landlordId = getLandlordScopeId(req.user);
    const { id } = req.params;
    const ipAddress = req.ip || req.headers['x-forwarded-for'] || '';
    const payment = await rentRollService.markPaymentAsPaid(landlordId, id, req.body, ipAddress);
    return res.status(200).json({
      success: true,
      message: 'Payment marked as paid successfully',
      data: payment,
    });
  } catch (err) {
    const statusCode = err.statusCode || 400;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function reviewPayment(req, res) {
  try {
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const payment = await rentRollService.reviewPayment(getLandlordScopeId(req.user), req.params.id, req.body, req.ip || '', context || {});
    return res.status(200).json({ success: true, data: payment });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ success: false, message: err.message });
  }
}

/** Shared by the landlord and tenant receipt routes: sends a PDF for download. */
export function sendPdf(res, { buffer, filename }) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, '_')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(200).send(buffer);
}

export async function getReceiptPdf(req, res) {
  try {
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const pdf = await rentRollService.getLandlordReceiptPdf(getLandlordScopeId(req.user), req.params.id, req.query.receipt, context || {});
    return sendPdf(res, pdf);
  } catch (err) {
    if (!err.statusCode) console.error('Receipt PDF failed:', err);
    return res.status(err.statusCode || 500).json({ success: false, message: err.statusCode ? err.message : 'The receipt could not be made. Please try again.' });
  }
}

export async function getPaymentEvidence(req, res) {
  try {
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const evidence = await rentRollService.getLandlordPaymentEvidence(getLandlordScopeId(req.user), req.params.id, context || {});
    const safeName = evidence.name.replace(/[\r\n"\\]/g, '_');
    res.setHeader('Content-Type', evidence.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    Readable.fromWeb(evidence.stream).pipe(res);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ success: false, message: err.message });
  }
}

export async function updatePayment(req, res) {
  try {
    const landlordId = getLandlordScopeId(req.user);
    const { id } = req.params;
    const ipAddress = req.ip || req.headers['x-forwarded-for'] || '';
    const payment = await rentRollService.updatePayment(landlordId, id, req.body, ipAddress);
    return res.status(200).json({
      success: true,
      message: 'Payment updated successfully',
      data: payment,
    });
  } catch (err) {
    const statusCode = err.statusCode || 400;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function deletePayment(req, res) {
  try {
    const landlordId = getLandlordScopeId(req.user);
    const { id } = req.params;
    const ipAddress = req.ip || req.headers['x-forwarded-for'] || '';
    const result = await rentRollService.deletePayment(landlordId, id, ipAddress);
    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (err) {
    const statusCode = err.statusCode || 400;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function exportRentRoll(req, res) {
  try {
    const landlordId = getLandlordScopeId(req.user);
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const result = await rentRollService.exportRentRoll(landlordId, req.query, context || {});
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function reversePaymentAllocation(req, res) {
  try {
    const data = await rentRollService.reversePaymentAllocation(getLandlordScopeId(req.user), req.params.id, req.params.allocationId, req.body, req.ip || '');
    return res.status(200).json({ success: true, message: 'Payment reversed', data });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ success: false, message: err.message });
  }
}

export async function remindTenant(req, res) {
  try {
    const context = req.user.role === 'staff' ? await getStaffPropertyScope(req.user) : {};
    const data = await rentRollService.remindTenant(req.user, getLandlordScopeId(req.user), req.params.id, context || {}, req.ip || '');
    return res.status(200).json({ success: true, data });
  } catch (err) { return res.status(err.statusCode || 500).json({ success: false, message: err.message }); }
}
