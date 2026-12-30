import { Router } from 'express';
import {
  completeSubmission,
  getSubmissionSummary,
  recordTelegramClick,
  saveSubmissionResponses,
  startOrResumeSubmission,
} from '../controllers/submissionController.js';
import { requireSubmissionAccess } from '../middleware/submissionAuth.js';

const router = Router();

router.post('/start', startOrResumeSubmission);
router.patch('/:id/responses', requireSubmissionAccess, saveSubmissionResponses);
router.post('/:id/complete', requireSubmissionAccess, completeSubmission);
router.get('/:id/summary', requireSubmissionAccess, getSubmissionSummary);
router.post('/:id/telegram-click', requireSubmissionAccess, recordTelegramClick);

export default router;
