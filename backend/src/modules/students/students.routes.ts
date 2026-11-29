import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { requireApproved } from '../../middlewares/requireApproved';
import * as studentsController from './students.controller';

const router = Router();

router.use(authenticateJWT, requireApproved);

router.get('/dashboard', studentsController.getStudentDashboard);
router.get(
  '/',
  authorizeRoles(['SuperAdmin', 'Supervisor', 'Teacher']),
  studentsController.listStudents
);
router.get('/:studentId', studentsController.getStudentById);
router.put(
  '/:studentId',
  authorizeRoles(['SuperAdmin']),
  studentsController.updateStudentFull
);

export default router;
