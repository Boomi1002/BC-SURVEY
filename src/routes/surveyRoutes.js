import { Router } from 'express';
import { getActiveSurvey } from '../controllers/publicSurveyController.js';

const router = Router();

router.get('/active', getActiveSurvey);

export default router;
