import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { requireApproved } from '../../middlewares/requireApproved';
import * as requestsController from './requests.controller';

const router = Router();

router.use(authenticateJWT, requireApproved);

router.get(
  '/students-directory',
  authorizeRoles(['Teacher', 'SuperAdmin']),
  requestsController.listStudentsDirectory
);
router.get('/', requestsController.listRequests);
router.post(
  '/',
  authorizeRoles(['Teacher', 'SuperAdmin']),
  requestsController.createRequest
);
router.patch(
  '/:requestId',
  authorizeRoles(['SuperAdmin']),
  requestsController.reviewRequest
);
router.delete(
  '/:requestId',
  authorizeRoles(['SuperAdmin']),
  requestsController.deleteRequest
);

export default router;
