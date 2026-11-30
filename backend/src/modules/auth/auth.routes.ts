import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import {
  loginFailedRateLimiter,
  otpResendRateLimiter,
  otpVerifyRateLimiter
} from '../../middlewares/rateLimiter';
import { requireApproved } from '../../middlewares/requireApproved';
import * as authController from './auth.controller';

const router = Router();

router.post('/register', authController.register);
router.post('/verify-otp', otpVerifyRateLimiter, authController.verifyOtp);
router.post('/resend-otp', otpResendRateLimiter, authController.resendOtp);
router.post('/login', loginFailedRateLimiter, authController.login);

router.post('/fcm-token', authenticateJWT, requireApproved, authController.updateFcmToken);
router.get('/me', authenticateJWT, requireApproved, authController.getMe);

export default router;
