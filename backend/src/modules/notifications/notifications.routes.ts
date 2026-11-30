import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { requireApproved } from '../../middlewares/requireApproved';
import * as notificationsController from './notifications.controller';

const router = Router();

router.use(authenticateJWT, requireApproved);

router.get('/', notificationsController.listNotifications);
router.get('/unread-count', notificationsController.getUnreadCount);
router.patch('/read-all', notificationsController.markAllAsRead);
router.patch('/:id/read', notificationsController.markAsRead);
router.delete('/', notificationsController.clearAllNotifications);
router.delete('/:id', notificationsController.deleteOneNotification);

export default router;
