import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { authenticateJWT } from '../../middlewares/authenticateJWT';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { AppError } from '../../middlewares/errorHandler';
import { requireApproved } from '../../middlewares/requireApproved';
import * as announcementsController from './announcements.controller';

const announcementsUploadDir = path.resolve(process.cwd(), 'uploads/announcements');
fs.mkdirSync(announcementsUploadDir, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain'
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, announcementsUploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, uniqueName);
  }
});

const uploadAttachment = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(
        new AppError(
          400,
          'نوع الملف غير مدعوم. يُسمح بالصور (PNG/JPG/WEBP) وملفات PDF و Word والنصوص فقط.'
        )
      );
      return;
    }
    cb(null, true);
  }
});

const router = Router();

router.use(authenticateJWT, requireApproved);

router.get('/', announcementsController.listAnnouncements);
router.post(
  '/',
  authorizeRoles(['SuperAdmin']),
  uploadAttachment.single('attachment'),
  announcementsController.createAnnouncement
);
router.delete('/:id', authorizeRoles(['SuperAdmin']), announcementsController.deleteAnnouncement);

export default router;
