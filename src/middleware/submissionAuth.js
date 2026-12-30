import { SurveySubmission } from '../models/SurveySubmission.js';

export async function requireSubmissionAccess(req, res, next) {
  try {
    const submissionId = req.params.id || req.body?.submissionId || req.query?.submissionId;
    const token = req.headers['x-submission-token'] || req.query?.token;

    if (!submissionId || !token) {
      return res.status(401).json({ error: 'Submission authorization token is required.' });
    }

    const submission = await SurveySubmission.findById(submissionId).select('+sessionToken');
    if (!submission) {
      return res.status(404).json({ error: 'Assessment session not found.' });
    }

    if (submission.sessionToken !== token) {
      return res.status(403).json({ error: 'You are not authorized to access this assessment.' });
    }

    req.submission = submission;
    next();
  } catch (err) {
    next(err);
  }
}
