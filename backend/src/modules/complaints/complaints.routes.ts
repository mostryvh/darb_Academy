import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { requireApproved } from '../../middlewares/requireApproved';
import * as complaintsController from './complaints.controller';

const router = Router();

router.use(authenticateJWT, requireApproved);

router.get('/targets', complaintsController.listComplaintTargets);
router.get('/', complaintsController.listComplaints);
router.post('/', complaintsController.createComplaint);

router.patch(
  '/:id/forward',
  authorizeRoles(['SuperAdmin']),
  complaintsController.forwardComplaint
);
router.patch(
  '/:id/reply',
  authorizeRoles(['SuperAdmin']),
  complaintsController.replyComplaint
);
router.delete(
  '/:id',
  authorizeRoles(['SuperAdmin']),
  complaintsController.deleteComplaint
);

export default router;
