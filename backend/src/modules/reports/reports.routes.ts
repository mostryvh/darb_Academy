import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { requireApproved } from '../../middlewares/requireApproved';
import * as reportsController from './reports.controller';

const router = Router();

router.use(authenticateJWT, requireApproved);

router.get('/', reportsController.listReports);
router.get('/:id', reportsController.getReportById);
router.post(
  '/',
  authorizeRoles(['SuperAdmin', 'Supervisor', 'Teacher']),
  reportsController.createReport
);
router.put(
  '/:id',
  authorizeRoles(['SuperAdmin', 'Supervisor', 'Teacher']),
  reportsController.updateReport
);
router.patch('/:id/review', reportsController.reviewReport);

export default router;
