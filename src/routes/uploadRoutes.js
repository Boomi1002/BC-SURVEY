import { Router } from 'express';
import {
  previewSubmissionFile,
  removeSubmissionFile,
  removeSubmissionVoice,
  uploadGeneralFile,
  uploadScreenshot,
  uploadVoiceRecording,
} from '../controllers/uploadController.js';
import { requireSubmissionAccess } from '../middleware/submissionAuth.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import { uploadMemory } from '../middleware/upload.js';

const router = Router();

router.post(
  '/screenshot',
  uploadLimiter,
  uploadMemory.single('file'),
  requireSubmissionAccess,
  uploadScreenshot
);

router.post(
  '/file',
  uploadLimiter,
  uploadMemory.single('file'),
  requireSubmissionAccess,
  uploadGeneralFile
);

router.get('/file/:fileId/preview', requireSubmissionAccess, previewSubmissionFile);
router.delete('/file/:fileId', requireSubmissionAccess, removeSubmissionFile);

router.post(
  '/voice',
  uploadLimiter,
  uploadMemory.single('audio'),
  requireSubmissionAccess,
  uploadVoiceRecording
);

router.delete('/voice/:voiceId', requireSubmissionAccess, removeSubmissionVoice);

export default router;
