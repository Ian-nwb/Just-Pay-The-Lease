import { Router } from 'express';
import { requireAuth, requireRole } from '../../../shared/middleware/auth.middleware.js';
import { strictActionLimiter } from '../../../shared/middleware/rateLimiter.middleware.js';
import { LandDocument, LandPaymentProof } from '../../../shared/models/land.model.js';
import * as land from './land.service.js';
import * as billing from './landBilling.service.js';
import * as companies from './landCompanies.service.js';
import * as documents from './landDocuments.service.js';
import * as inquiries from './landInquiries.service.js';
import { handle, singleUpload } from './landInput.js';
import * as listings from './landListings.service.js';
import * as permits from './landPermits.service.js';
import * as proofs from './landProofs.service.js';
import { findOwned } from './landShared.js';

const router = Router();
router.use(requireAuth, requireRole('landlord'));

router.get('/', handle((owner) => land.getPortfolio(owner)));

router.post('/sites', handle((owner, req) => land.createSite(owner, req.body), 201));
router.put('/sites/:id', handle((owner, req) => land.updateSite(owner, req.params.id, req.body)));
router.delete('/sites/:id', handle((owner, req) => land.removeSite(owner, req.params.id)));

router.post('/sites/:id/parcels', handle((owner, req) => land.createParcel(owner, req.params.id, req.body), 201));
router.put('/parcels/:id', handle((owner, req) => land.updateParcel(owner, req.params.id, req.body)));
router.delete('/parcels/:id', handle((owner, req) => land.removeParcel(owner, req.params.id)));

const photoUpload = singleUpload('photo', 8);
router.put('/parcels/:id/listing', handle((owner, req) => listings.saveListing(owner, req.params.id, req.body)));
router.post('/parcels/:id/sold', handle((owner, req) => listings.markParcelSold(owner, req.params.id, req.body)));
router.delete('/parcels/:id/sold', handle((owner, req) => listings.unmarkParcelSold(owner, req.params.id)));
router.post('/parcels/:id/photos', strictActionLimiter, photoUpload, handle((owner, req) => listings.addPhoto(owner, req.params.id, req.file), 201));
router.delete('/parcels/:id/photos/:photoId', handle((owner, req) => listings.removePhoto(owner, req.params.id, req.params.photoId)));

router.post('/inquiries', handle((owner, req) => inquiries.createInquiry(owner, req.body), 201));
router.put('/inquiries/:id', handle((owner, req) => inquiries.updateInquiry(owner, req.params.id, req.body)));
router.delete('/inquiries/:id', handle((owner, req) => inquiries.removeInquiry(owner, req.params.id)));
router.post('/inquiries/:id/notes', handle((owner, req) => inquiries.addNote(owner, req.params.id, req.body), 201));
router.post('/inquiries/:id/company', handle((owner, req) => inquiries.companyFromInquiry(owner, req.params.id)));

router.post('/businesses', handle((owner, req) => land.createBusiness(owner, req.body), 201));
router.put('/businesses/:id', handle((owner, req) => land.updateBusiness(owner, req.params.id, req.body)));

router.post('/leases/preview', handle((owner, req) => land.previewLease(owner, req.body)));
router.post('/leases', handle((owner, req) => land.createLease(owner, req.body), 201));
router.put('/leases/:id', handle((owner, req) => land.updateLease(owner, req.params.id, req.body)));
router.post('/leases/:id/terminate/preview', handle((owner, req) => land.previewTermination(owner, req.params.id, req.body)));
router.put('/leases/:id/deposit-return', handle((owner, req) => land.returnDeposit(owner, req.params.id, req.body)));
router.delete('/leases/:id/deposit-return', handle((owner, req) => land.undoDepositReturn(owner, req.params.id)));
router.post('/leases/:id/terminate', handle((owner, req) => land.terminateLease(owner, req.params.id, req.body)));
router.delete('/leases/:id', handle((owner, req) => land.cancelLease(owner, req.params.id)));

router.post('/bills/:id/payments', handle((owner, req) => billing.addPayment(owner, req.params.id, req.body), 201));
router.delete('/bills/:id/payments/:paymentId', handle((owner, req) => billing.removePayment(owner, req.params.id, req.params.paymentId)));
router.put('/bills/:id/refund', handle((owner, req) => billing.recordRefund(owner, req.params.id, req.body)));
router.delete('/bills/:id/refund', handle((owner, req) => billing.undoRefund(owner, req.params.id)));
router.put('/bills/:id/invoice', handle((owner, req) => billing.setInvoice(owner, req.params.id, req.body)));
router.put('/bills/:id/certificate', handle((owner, req) => billing.setCertificate(owner, req.params.id, req.body)));
router.post('/bills/:id/cancel', handle((owner, req) => billing.cancelBill(owner, req.params.id, req.body)));
router.post('/bills/:id/reissue', handle((owner, req) => billing.reissueBill(owner, req.params.id)));
router.get('/bills/export', handle(async (owner, req) => {
  const { filename, csv } = await billing.exportBills(owner);
  req.res.attachment(filename).type('text/csv; charset=utf-8').send(csv);
}));

router.post('/leases/:id/permits', handle((owner, req) => permits.createPermit(owner, req.params.id, req.body), 201));
router.put('/permits/:id', handle((owner, req) => permits.updatePermit(owner, req.params.id, req.body)));
router.delete('/permits/:id', handle((owner, req) => permits.removePermit(owner, req.params.id)));

router.post('/businesses/:id/logins', handle((owner, req) => companies.inviteLogin(owner, req.params.id, req.body), 201));
router.delete('/logins/:id', handle((owner, req) => companies.removeLogin(owner, req.params.id)));
router.post('/proofs/:id/review', handle((owner, req) => proofs.reviewProof(owner, req.params.id, req.body)));
router.get('/proofs/:id/receipt', handle(async (owner, req) => proofs.sendReceipt(req.res, await findOwned(LandPaymentProof, owner, req.params.id, 'Receipt'))));

const documentUpload = singleUpload('file', 10);
router.post('/documents', strictActionLimiter, documentUpload, handle((owner, req) => documents.uploadDocument(owner, req.body, req.file), 201));
router.put('/documents/:id', handle((owner, req) => documents.updateDocument(owner, req.params.id, req.body)));
router.delete('/documents/:id', handle((owner, req) => documents.removeDocument(owner, req.params.id)));
router.get('/documents/:id/file', handle(async (owner, req) => documents.sendDocument(req.res, await findOwned(LandDocument, owner, req.params.id, 'Document'), req.query.signed === '1')));
router.post('/documents/:id/signing', handle((owner, req) => documents.requestSigning(owner, req.params.id)));
router.delete('/documents/:id/signing', handle((owner, req) => documents.withdrawSigning(owner, req.params.id)));
router.post('/documents/:id/sign', strictActionLimiter, handle((owner, req) => documents.signAsOwner(owner, req.params.id, req.body, req.ip)));

export default router;
