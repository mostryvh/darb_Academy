import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { AppError } from '../../middlewares/errorHandler';
import { requireApproved } from '../../middlewares/requireApproved';
import * as paymentsController from './payments.controller';

const paymentsUploadDir = path.resolve(process.cwd(), 'uploads/payments');
fs.mkdirSync(paymentsUploadDir, { recursive: true });

const ALLOWED_RECEIPT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf'
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, paymentsUploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, uniqueName);
  }
});

const uploadReceipt = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_RECEIPT_MIMES.has(file.mimetype)) {
      cb(
        new AppError(
          400,
          'نوع الملف غير مدعوم. يُسمح بصور الإيصال (PNG/JPG/WEBP/GIF) أو PDF فقط.'
        )
      );
      return;
    }
    cb(null, true);
  }
});

const router = Router();

router.use(authenticateJWT, requireApproved);

router.get(
  '/',
  authorizeRoles(['SuperAdmin', 'Supervisor', 'Student']),
  paymentsController.listPayments
);

router.post(
  '/',
  authorizeRoles(['Student']),
  uploadReceipt.single('receipt'),
  paymentsController.submitPayment
);

router.put(
  '/:id',
  authorizeRoles(['Student']),
  uploadReceipt.single('receipt'),
  paymentsController.updateRejectedPayment
);

router.patch(
  '/:id/review',
  authorizeRoles(['SuperAdmin', 'Supervisor']),
  paymentsController.reviewPayment
);

router.post(
  '/remind',
  authorizeRoles(['SuperAdmin', 'Supervisor']),
  paymentsController.remindPayment
);

router.post(
  '/remind-all',
  authorizeRoles(['SuperAdmin', 'Supervisor']),
  paymentsController.remindAllPayments
);

export default router;
