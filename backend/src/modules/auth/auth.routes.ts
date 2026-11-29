import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authRateLimiter } from '../../middlewares/rateLimiter';
import { requireApproved } from '../../middlewares/requireApproved';
import * as authController from './auth.controller';

const router = Router();

router.post('/register', authRateLimiter, authController.register);
router.post('/verify-otp', authRateLimiter, authController.verifyOtp);
router.post('/resend-otp', authRateLimiter, authController.resendOtp);
router.post('/login', authRateLimiter, authController.login);

router.post('/fcm-token', authenticateJWT, requireApproved, authController.updateFcmToken);
router.get('/me', authenticateJWT, requireApproved, authController.getMe);

export default router;
