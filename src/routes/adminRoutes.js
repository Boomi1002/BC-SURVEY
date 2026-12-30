import { Router } from 'express';
import { requireAdmin, requireSuperAdmin } from '../middleware/auth.js';
import * as analyticsCtrl from '../controllers/adminAnalyticsController.js';
import * as studentsCtrl from '../controllers/adminStudentsController.js';
import * as mediaCtrl from '../controllers/adminMediaController.js';
import * as builderCtrl from '../controllers/adminSurveyBuilderController.js';
import * as settingsCtrl from '../controllers/adminSettingsController.js';

const router = Router();

router.use(requireAdmin);

// Analytics modules
router.get('/analytics/overview', analyticsCtrl.overview);
router.get('/analytics/career', analyticsCtrl.career);
router.get('/analytics/learning', analyticsCtrl.learning);
router.get('/analytics/time-management', analyticsCtrl.timeManagement);
router.get('/analytics/digital-wellbeing', analyticsCtrl.digitalWellbeing);
router.get('/analytics/challenges', analyticsCtrl.challenges);
router.get('/analytics/expected-support', analyticsCtrl.expectedSupport);
router.get('/analytics/telegram', analyticsCtrl.telegram);
router.patch('/telegram/:submissionId/verify', analyticsCtrl.updateTelegramVerification);

// Students & individual assessments
router.get('/students', studentsCtrl.listStudents);
router.get('/students/export', studentsCtrl.exportStudentsData);
router.get('/students/:studentId', studentsCtrl.getStudentProfile);
router.get('/students/:studentId/export', studentsCtrl.exportSingleStudent);
router.delete('/students/:studentId', studentsCtrl.deleteStudentRecord);

// Protected screenshots, general files, and voice recordings
router.get('/files', mediaCtrl.listScreenshots);
router.get('/files/:fileId/content', mediaCtrl.streamScreenshotOrFile);
router.delete('/files/:fileId', mediaCtrl.deleteUploadedFile);

router.get('/voice', mediaCtrl.listVoiceRecordings);
router.get('/voice/:voiceId/stream', mediaCtrl.streamVoiceRecording);
router.patch('/voice/:voiceId', mediaCtrl.updateVoiceRecording);
router.delete('/voice/:voiceId', mediaCtrl.deleteVoiceRecording);

// Dynamic Survey Builder
router.get('/survey/versions', builderCtrl.listVersions);
router.get('/survey/versions/:versionId', builderCtrl.getVersionDetail);
router.post('/survey/draft', builderCtrl.createOrGetDraft);
router.patch('/survey/versions/:versionId', builderCtrl.updateVersionMeta);
router.post('/survey/versions/:versionId/publish', builderCtrl.publishVersion);

router.post('/survey/versions/:versionId/sections', builderCtrl.createSection);
router.patch('/survey/sections/:sectionId', builderCtrl.updateSection);
router.delete('/survey/sections/:sectionId', builderCtrl.deleteSection);
router.post('/survey/sections/:sectionId/duplicate', builderCtrl.duplicateSection);
router.put('/survey/versions/:versionId/sections/reorder', builderCtrl.reorderSections);

router.post('/survey/sections/:sectionId/questions', builderCtrl.createQuestion);
router.patch('/survey/questions/:questionId', builderCtrl.updateQuestion);
router.delete('/survey/questions/:questionId', builderCtrl.deleteQuestion);
router.post('/survey/questions/:questionId/duplicate', builderCtrl.duplicateQuestion);
router.put('/survey/sections/:sectionId/questions/reorder', builderCtrl.reorderQuestions);

// Settings & Data Retention
router.get('/settings', settingsCtrl.getSettings);
router.patch('/settings', settingsCtrl.updateSettings);
router.post('/settings/admins', requireSuperAdmin, settingsCtrl.createAdminAccount);
router.post('/settings/purge-drafts', settingsCtrl.purgeStaleDrafts);

export default router;
