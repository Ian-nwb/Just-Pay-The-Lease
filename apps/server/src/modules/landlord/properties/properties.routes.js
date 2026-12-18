import { Router } from 'express';
import { requireAuth, requireRole } from '../../../shared/middleware/auth.middleware.js';
import multer from 'multer';
import { strictActionLimiter } from '../../../shared/middleware/rateLimiter.middleware.js';
import * as homes from '../../homes/homes.service.js';
import { handle, singleUpload } from '../land/landInput.js';
import * as propertyController from './properties.controller.js';

const router = Router();
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

// Protect all routes: Landlord only
router.use(requireAuth, requireRole('landlord'));

// Property routes
router.get('/', propertyController.getProperties);
router.post('/', propertyController.createProperty);
router.get('/:id', propertyController.getPropertyById);
router.put('/:id', propertyController.updateProperty);
router.post('/:id/image', imageUpload.single('image'), propertyController.updatePropertyImage);
router.delete('/:id', propertyController.deleteProperty);

// Unit nested routes
router.post('/:id/units', propertyController.addUnit);
router.delete('/:propertyId/units/:unitId', propertyController.deleteUnit);

// Public advert of one unit
router.get('/units/:unitId/listing', handle((owner, req) => homes.getHomeListing(owner, req.params.unitId)));
router.put('/units/:unitId/listing', handle((owner, req) => homes.saveHomeListing(owner, req.params.unitId, req.body)));
router.post('/units/:unitId/photos', strictActionLimiter, singleUpload('photo', 8), handle((owner, req) => homes.addHomePhoto(owner, req.params.unitId, req.file), 201));
router.delete('/units/:unitId/photos/:photoId', handle((owner, req) => homes.removeHomePhoto(owner, req.params.unitId, req.params.photoId)));

export default router;
