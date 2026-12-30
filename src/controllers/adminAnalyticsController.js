import {
  getCareerAnalytics,
  getChallengesAnalytics,
  getDigitalWellbeingAnalytics,
  getExpectedSupportAnalytics,
  getLearningAnalytics,
  getOverviewAnalytics,
  getTelegramAnalytics,
  getTimeManagementAnalytics,
} from '../services/analyticsService.js';
import { SurveySubmission } from '../models/SurveySubmission.js';

export async function overview(_req, res, next) {
  try {
    const data = await getOverviewAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function career(_req, res, next) {
  try {
    const data = await getCareerAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function learning(_req, res, next) {
  try {
    const data = await getLearningAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function timeManagement(_req, res, next) {
  try {
    const data = await getTimeManagementAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function digitalWellbeing(_req, res, next) {
  try {
    const data = await getDigitalWellbeingAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function challenges(_req, res, next) {
  try {
    const data = await getChallengesAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function expectedSupport(_req, res, next) {
  try {
    const data = await getExpectedSupportAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function telegram(_req, res, next) {
  try {
    const data = await getTelegramAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function updateTelegramVerification(req, res, next) {
  try {
    const { submissionId } = req.params;
    const verified = Boolean(req.body?.verified);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : undefined;

    const submission = await SurveySubmission.findById(submissionId);
    if (!submission) {
      return res.status(404).json({ error: 'Submission not found.' });
    }

    submission.telegramMembershipVerified = verified;
    submission.telegramVerifiedAt = verified ? new Date() : null;
    if (notes !== undefined) {
      submission.telegramNotes = notes;
    }
    await submission.save();

    res.json({
      submissionId: submission._id,
      telegramMembershipVerified: submission.telegramMembershipVerified,
      telegramVerifiedAt: submission.telegramVerifiedAt,
      telegramNotes: submission.telegramNotes,
    });
  } catch (err) {
    next(err);
  }
}
