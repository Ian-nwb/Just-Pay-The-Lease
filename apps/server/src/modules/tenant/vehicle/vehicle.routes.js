import { Router } from 'express';
import vehicleController from './vehicle.controller.js';
import { requireAuth, requireRole } from '../../../shared/middleware/auth.middleware.js';

const router = Router();
router.use(requireAuth, requireRole('tenant'));

router.get('/', vehicleController.getVehicles);
router.post('/', vehicleController.createVehicle);
router.delete('/:id', vehicleController.deleteVehicle);

export default router;