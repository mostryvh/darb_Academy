import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { requireApproved } from '../../middlewares/requireApproved';
import * as usersController from './users.controller';

const router = Router();

router.use(authenticateJWT, requireApproved);

router.get('/', authorizeRoles(['SuperAdmin', 'Supervisor']), usersController.listUsers);
router.get('/pending', authorizeRoles(['SuperAdmin']), usersController.listPendingUsers);
router.get(
  '/supervisors-overview',
  authorizeRoles(['SuperAdmin']),
  usersController.getSupervisorsTeachersOverview
);
router.get('/:userId', authorizeRoles(['SuperAdmin', 'Supervisor']), usersController.getUserById);

router.post('/', authorizeRoles(['SuperAdmin']), usersController.createUser);
router.patch('/:userId/approve', authorizeRoles(['SuperAdmin']), usersController.approveUser);
router.patch('/:userId/reject', authorizeRoles(['SuperAdmin']), usersController.rejectUser);
router.patch('/:userId/deactivate', authorizeRoles(['SuperAdmin']), usersController.deactivateUser);
router.patch('/:userId', authorizeRoles(['SuperAdmin']), usersController.updateUser);
router.delete('/:userId', authorizeRoles(['SuperAdmin']), usersController.deleteUser);

router.post(
  '/:supervisorId/teachers',
  authorizeRoles(['SuperAdmin']),
  usersController.assignSupervisorTeacher
);
router.delete(
  '/:supervisorId/teachers/:teacherId',
  authorizeRoles(['SuperAdmin']),
  usersController.unassignSupervisorTeacher
);

export default router;
