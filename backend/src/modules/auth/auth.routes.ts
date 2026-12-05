import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import {
  loginFailedRateLimiter,
  loginIpFailedRateLimiter,
  otpResendIpRateLimiter,
  otpResendRateLimiter,
  otpVerifyIpRateLimiter,
  otpVerifyRateLimiter,
  registerRateLimiter
} from '../../middlewares/rateLimiter';
import { requireApproved } from '../../middlewares/requireApproved';
import * as authController from './auth.controller';

const router = Router();

router.post('/register', registerRateLimiter, authController.register);
router.post('/verify-otp', otpVerifyIpRateLimiter, otpVerifyRateLimiter, authController.verifyOtp);
router.post('/resend-otp', otpResendIpRateLimiter, otpResendRateLimiter, authController.resendOtp);
router.post(
  '/forgot-password',
  otpResendIpRateLimiter,
  otpResendRateLimiter,
  authController.forgotPassword
);
router.post(
  '/reset-password',
  otpVerifyIpRateLimiter,
  otpVerifyRateLimiter,
  authController.resetPassword
);
router.post('/login', loginIpFailedRateLimiter, loginFailedRateLimiter, authController.login);

router.post('/fcm-token', authenticateJWT, requireApproved, authController.updateFcmToken);
router.get('/me', authenticateJWT, requireApproved, authController.getMe);

export default router;
