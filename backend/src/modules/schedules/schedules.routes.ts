import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { requireApproved } from '../../middlewares/requireApproved';
import * as schedulesController from './schedules.controller';

const router = Router();

// Circle systems: public GET for registration form; SuperAdmin manages create/update
router.get('/circle-systems', schedulesController.listCircleSystems);
router.post(
  '/circle-systems',
  authenticateJWT,
  requireApproved,
  authorizeRoles(['SuperAdmin']),
  schedulesController.createCircleSystem
);
router.put(
  '/circle-systems/:id',
  authenticateJWT,
  requireApproved,
  authorizeRoles(['SuperAdmin']),
  schedulesController.updateCircleSystem
);

// Session schedules (all authenticated & approved roles)
router.use(authenticateJWT, requireApproved);

router.get('/', schedulesController.listSchedules);
router.patch(
  '/approval-batch',
  authorizeRoles(['SuperAdmin', 'Supervisor']),
  schedulesController.approveBatchSchedules
);
router.get('/:scheduleId', schedulesController.getScheduleById);
router.post(
  '/',
  authorizeRoles(['SuperAdmin', 'Teacher']),
  schedulesController.createSchedule
);
router.patch(
  '/:scheduleId/approval',
  authorizeRoles(['SuperAdmin', 'Supervisor']),
  schedulesController.approveSchedule
);
router.patch(
  '/:scheduleId/confirm',
  authorizeRoles(['Student']),
  schedulesController.confirmStudentSchedule
);
router.patch(
  '/:scheduleId/status',
  authorizeRoles(['SuperAdmin', 'Teacher']),
  schedulesController.updateSchedule
);
router.patch(
  '/:scheduleId',
  authorizeRoles(['SuperAdmin', 'Teacher']),
  schedulesController.updateSchedule
);
router.delete(
  '/:scheduleId',
  authorizeRoles(['SuperAdmin']),
  schedulesController.deleteSchedule
);

export default router;
