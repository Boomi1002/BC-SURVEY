import crypto from 'crypto';
import { Student } from '../models/Student.js';
import { SurveyVersion } from '../models/SurveyVersion.js';
import { SurveySection } from '../models/SurveySection.js';
import { SurveyQuestion } from '../models/SurveyQuestion.js';
import { SurveySubmission } from '../models/SurveySubmission.js';
import { StudentResponse } from '../models/StudentResponse.js';
import { SystemSettings } from '../models/SystemSettings.js';
import {
  getApplicableSectionsAndQuestions,
  isEmptyValue,
} from '../services/conditionalEngine.js';

function resolveLabelsSnapshot(question, answerValue) {
  if (answerValue === null || answerValue === undefined) return [];
  if (question.type === 'single_choice' || question.type === 'dropdown') {
    const opt = (question.options || []).find((o) => o.value === answerValue);
    return [opt ? opt.label : String(answerValue)];
  }
  if (question.type === 'multiple_choice' && Array.isArray(answerValue)) {
    return answerValue.map((val) => {
      const opt = (question.options || []).find((o) => o.value === val);
      return opt ? opt.label : String(val);
    });
  }
  if (question.type === 'time_duration' && typeof answerValue === 'object') {
    const h = Number(answerValue.hours) || 0;
    const m = Number(answerValue.minutes) || 0;
    if (h === 0 && m === 0) return ['No (0h 0m)'];
    return [`${h}h ${m}m`];
  }
  if (question.type === 'image_upload' || question.type === 'file_upload') {
    return [answerValue?.originalName || 'Uploaded file'];
  }
  if (question.type === 'audio_recording') {
    const secs = Number(answerValue?.durationSeconds) || 0;
    return [`Voice recording (${secs}s)`];
  }
  return [String(answerValue)];
}

async function recalculateCompletion(submission, versionId) {
  const [sections, questions, responses] = await Promise.all([
    SurveySection.find({ surveyVersionId: versionId, isEnabled: true }).lean(),
    SurveyQuestion.find({ surveyVersionId: versionId, isEnabled: true }).lean(),
    StudentResponse.find({ submissionId: submission._id }).lean(),
  ]);

  const answersMap = {};
  for (const r of responses) {
    answersMap[r.questionKey] = r.answerValue;
  }

  const { visibleQuestions } = getApplicableSectionsAndQuestions(sections, questions, answersMap);
  const visibleKeys = new Set(visibleQuestions.map((q) => q.questionKey));

  const answeredCount = responses.filter(
    (r) => visibleKeys.has(r.questionKey) && !isEmptyValue(r.answerValue)
  ).length;
  const totalApplicableQuestions = visibleQuestions.length;
  const completionPercentage =
    totalApplicableQuestions > 0
      ? Math.min(100, Math.round((answeredCount / totalApplicableQuestions) * 100))
      : 0;

  submission.answeredCount = answeredCount;
  submission.totalApplicableQuestions = totalApplicableQuestions;
  submission.completionPercentage = completionPercentage;
  await submission.save();

  return { visibleQuestions, answersMap, responses };
}

export async function startOrResumeSubmission(req, res, next) {
  try {
    const settings = await SystemSettings.findOne({ key: 'global' }).lean();
    if (settings && settings.surveyAcceptingResponses === false) {
      return res.status(403).json({ error: 'The survey is currently closed to new responses.' });
    }

    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const dateOfBirthRaw = req.body?.dateOfBirth;

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const dob = new Date(dateOfBirthRaw);
    if (!dateOfBirthRaw || Number.isNaN(dob.getTime())) {
      return res.status(400).json({ error: 'Please enter a valid date of birth.' });
    }

    const version = await SurveyVersion.findOne({ status: 'published' }).sort({ versionNumber: -1 });
    if (!version) {
      return res.status(404).json({ error: 'No published survey found.' });
    }

    const student = await Student.findOneAndUpdate(
      { email },
      { fullName, dateOfBirth: dob, email, lastSubmissionAt: new Date() },
      { upsert: true, new: true, runValidators: true }
    );

    // Resume an active in-progress draft for this student & version if one exists, otherwise create a fresh submission
    let submission = await SurveySubmission.findOne({
      studentId: student._id,
      surveyVersionId: version._id,
      status: 'in_progress',
    }).select('+sessionToken');

    if (!submission) {
      const sessionToken = crypto.randomBytes(24).toString('hex');
      submission = await SurveySubmission.create({
        studentId: student._id,
        surveyVersionId: version._id,
        surveyVersionNumber: version.versionNumber,
        sessionToken,
        status: 'in_progress',
        startedAt: new Date(),
      });
    }

    const { responses } = await recalculateCompletion(submission, version._id);
    const savedAnswers = {};
    for (const r of responses) {
      savedAnswers[r.questionKey] = r.answerValue;
    }

    return res.status(201).json({
      submissionId: submission._id,
      sessionToken: submission.sessionToken,
      status: submission.status,
      surveyVersionId: version._id,
      surveyVersionNumber: version.versionNumber,
      student: {
        _id: student._id,
        fullName: student.fullName,
        email: student.email,
        dateOfBirth: student.dateOfBirth,
      },
      savedAnswers,
      completionPercentage: submission.completionPercentage,
    });
  } catch (err) {
    next(err);
  }
}

export async function saveSubmissionResponses(req, res, next) {
  try {
    const submission = req.submission;
    const answers = req.body?.answers;
    const currentSectionKey = req.body?.currentSectionKey;

    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
      return res.status(400).json({ error: 'Answers payload must be an object.' });
    }

    const [sections, questions] = await Promise.all([
      SurveySection.find({ surveyVersionId: submission.surveyVersionId }).lean(),
      SurveyQuestion.find({ surveyVersionId: submission.surveyVersionId }).lean(),
    ]);

    const sectionById = new Map(sections.map((s) => [String(s._id), s]));
    const questionByKey = new Map(questions.map((q) => [q.questionKey, q]));

    const ops = [];
    for (const [questionKey, answerValue] of Object.entries(answers)) {
      const question = questionByKey.get(questionKey);
      if (!question) continue;
      const section = sectionById.get(String(question.sectionId));

      const uploadedFileId =
        answerValue && typeof answerValue === 'object' && answerValue.fileId
          ? answerValue.fileId
          : null;
      const voiceRecordingId =
        answerValue && typeof answerValue === 'object' && answerValue.voiceRecordingId
          ? answerValue.voiceRecordingId
          : null;

      ops.push({
        updateOne: {
          filter: { submissionId: submission._id, questionKey },
          update: {
            $set: {
              studentId: submission.studentId,
              surveyVersionId: submission.surveyVersionId,
              sectionId: question.sectionId,
              sectionKey: question.sectionKey,
              sectionTitleSnapshot: section?.title || question.sectionKey,
              questionId: question._id,
              questionKey: question.questionKey,
              questionTitleSnapshot: question.title,
              questionTypeSnapshot: question.type,
              analyticsTagSnapshot: question.analyticsTag || '',
              answerValue,
              answerLabelsSnapshot: resolveLabelsSnapshot(question, answerValue),
              uploadedFileId,
              voiceRecordingId,
              answeredAt: new Date(),
            },
          },
          upsert: true,
        },
      });
    }

    if (ops.length > 0) {
      await StudentResponse.bulkWrite(ops);
    }

    if (typeof currentSectionKey === 'string') {
      submission.currentSectionKey = currentSectionKey;
    }

    await recalculateCompletion(submission, submission.surveyVersionId);

    return res.json({
      submissionId: submission._id,
      status: submission.status,
      answeredCount: submission.answeredCount,
      totalApplicableQuestions: submission.totalApplicableQuestions,
      completionPercentage: submission.completionPercentage,
    });
  } catch (err) {
    next(err);
  }
}

export async function completeSubmission(req, res, next) {
  try {
    const submission = req.submission;

    // Save any final answers provided along with completion
    if (req.body?.answers && typeof req.body.answers === 'object') {
      req.body.currentSectionKey = 'completed';
      const [sections, questions] = await Promise.all([
        SurveySection.find({ surveyVersionId: submission.surveyVersionId }).lean(),
        SurveyQuestion.find({ surveyVersionId: submission.surveyVersionId }).lean(),
      ]);
      const sectionById = new Map(sections.map((s) => [String(s._id), s]));
      const questionByKey = new Map(questions.map((q) => [q.questionKey, q]));

      const ops = [];
      for (const [questionKey, answerValue] of Object.entries(req.body.answers)) {
        const question = questionByKey.get(questionKey);
        if (!question) continue;
        const section = sectionById.get(String(question.sectionId));
        ops.push({
          updateOne: {
            filter: { submissionId: submission._id, questionKey },
            update: {
              $set: {
                studentId: submission.studentId,
                surveyVersionId: submission.surveyVersionId,
                sectionId: question.sectionId,
                sectionKey: question.sectionKey,
                sectionTitleSnapshot: section?.title || question.sectionKey,
                questionId: question._id,
                questionKey: question.questionKey,
                questionTitleSnapshot: question.title,
                questionTypeSnapshot: question.type,
                analyticsTagSnapshot: question.analyticsTag || '',
                answerValue,
                answerLabelsSnapshot: resolveLabelsSnapshot(question, answerValue),
                uploadedFileId: answerValue?.fileId || null,
                voiceRecordingId: answerValue?.voiceRecordingId || null,
                answeredAt: new Date(),
              },
            },
            upsert: true,
          },
        });
      }
      if (ops.length > 0) await StudentResponse.bulkWrite(ops);
    }

    const { visibleQuestions, answersMap } = await recalculateCompletion(
      submission,
      submission.surveyVersionId
    );

    const missingRequired = visibleQuestions.filter(
      (q) => q.isRequired && isEmptyValue(answersMap[q.questionKey])
    );

    if (missingRequired.length > 0) {
      return res.status(400).json({
        error: 'Please complete all required questions before submitting.',
        missingQuestions: missingRequired.map((q) => ({
          questionKey: q.questionKey,
          sectionKey: q.sectionKey,
          title: q.title,
        })),
      });
    }

    submission.status = 'completed';
    submission.completedAt = submission.completedAt || new Date();
    submission.completionPercentage = 100;
    await submission.save();

    return res.json({
      submissionId: submission._id,
      status: submission.status,
      completedAt: submission.completedAt,
      completionPercentage: submission.completionPercentage,
    });
  } catch (err) {
    next(err);
  }
}

export async function getSubmissionSummary(req, res, next) {
  try {
    const submission = req.submission;
    const [student, sections, questions, responses, settings] = await Promise.all([
      Student.findById(submission.studentId).lean(),
      SurveySection.find({ surveyVersionId: submission.surveyVersionId, isEnabled: true })
        .sort({ order: 1 })
        .lean(),
      SurveyQuestion.find({ surveyVersionId: submission.surveyVersionId, isEnabled: true })
        .sort({ order: 1 })
        .lean(),
      StudentResponse.find({ submissionId: submission._id }).lean(),
      SystemSettings.findOne({ key: 'global' }).lean(),
    ]);

    const responseByKey = new Map(responses.map((r) => [r.questionKey, r]));
    const answersMap = {};
    for (const r of responses) {
      answersMap[r.questionKey] = r.answerValue;
    }

    const { visibleSections, visibleQuestions } = getApplicableSectionsAndQuestions(
      sections,
      questions,
      answersMap
    );

    const sectionSummaries = visibleSections.map((sec) => {
      const secQuestions = visibleQuestions.filter((q) => q.sectionKey === sec.sectionKey);
      return {
        sectionKey: sec.sectionKey,
        title: sec.title,
        screenType: sec.screenType,
        items: secQuestions.map((q) => {
          const r = responseByKey.get(q.questionKey);
          return {
            questionKey: q.questionKey,
            title: q.title,
            type: q.type,
            analyticsTag: q.analyticsTag || '',
            answerValue: r?.answerValue ?? null,
            answerLabels: r?.answerLabelsSnapshot || [],
          };
        }),
      };
    });

    return res.json({
      submission: {
        _id: submission._id,
        status: submission.status,
        answeredCount: submission.answeredCount,
        totalApplicableQuestions: submission.totalApplicableQuestions,
        completionPercentage: submission.completionPercentage,
        completedAt: submission.completedAt,
        telegramJoinClicked: submission.telegramJoinClicked,
      },
      student: {
        fullName: student?.fullName || '',
        email: student?.email || '',
      },
      sections: sectionSummaries,
      telegram: {
        inviteUrl: settings?.telegramInviteUrl || '',
        title: settings?.telegramCommunityTitle || '',
        description: settings?.telegramCommunityDescription || '',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function recordTelegramClick(req, res, next) {
  try {
    const submission = req.submission;
    if (!submission.telegramJoinClicked) {
      submission.telegramJoinClicked = true;
      submission.telegramJoinClickedAt = new Date();
      await submission.save();
    }
    return res.json({
      telegramJoinClicked: submission.telegramJoinClicked,
      telegramJoinClickedAt: submission.telegramJoinClickedAt,
    });
  } catch (err) {
    next(err);
  }
}
