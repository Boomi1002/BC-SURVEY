import { UploadedFile } from '../models/UploadedFile.js';
import { VoiceRecording } from '../models/VoiceRecording.js';
import { StudentResponse } from '../models/StudentResponse.js';
import { SurveyQuestion } from '../models/SurveyQuestion.js';
import { SurveySection } from '../models/SurveySection.js';
import { SystemSettings } from '../models/SystemSettings.js';
import {
  detectImageSignature,
  normalizeMimeType,
  removeStoredFile,
  saveBufferToStorage,
  streamProtectedMedia,
} from '../services/storageService.js';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'video/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
]);

const ALLOWED_GENERAL_FILE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export async function uploadScreenshot(req, res, next) {
  try {
    const submission = req.submission;
    const questionKey = String(req.body?.questionKey || 'q_dw_screenshot').trim();
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'Please select a screenshot image to upload.' });
    }

    const settings = await SystemSettings.findOne({ key: 'global' }).lean();
    const maxBytes = (settings?.maxScreenshotSizeMB || 5) * 1024 * 1024;
    if (file.size > maxBytes) {
      return res.status(400).json({
        error: `Screenshot exceeds maximum allowed size of ${settings?.maxScreenshotSizeMB || 5} MB.`,
      });
    }

    const detectedMime = detectImageSignature(file.buffer);
    if (!detectedMime) {
      return res.status(400).json({
        error: 'Invalid image file. Only genuine PNG, JPG, or JPEG screenshots are allowed.',
      });
    }

    // Soft-delete any previous screenshot for this submission & questionKey and clean disk
    const existing = await UploadedFile.find({
      submissionId: submission._id,
      questionKey,
      category: 'screenshot',
      status: 'active',
    }).select('+storagePath');

    for (const old of existing) {
      old.status = 'deleted';
      await old.save();
      await removeStoredFile(old);
    }

    const stored = await saveBufferToStorage({
      category: 'screenshot',
      buffer: file.buffer,
      mimeType: detectedMime,
      originalName: file.originalname,
    });

    const record = await UploadedFile.create({
      studentId: submission.studentId,
      submissionId: submission._id,
      questionKey,
      category: 'screenshot',
      originalName: file.originalname || 'screentime.png',
      storedName: stored.storedName,
      storageDriver: stored.storageDriver,
      storagePath: stored.storagePath,
      gridfsFileId: stored.gridfsFileId,
      cloudinaryPublicId: stored.cloudinaryPublicId || '',
      cloudinaryResourceType: stored.cloudinaryResourceType || 'image',
      mimeType: detectedMime,
      sizeBytes: file.size,
      status: 'active',
    });

    const answerPayload = {
      fileId: String(record._id),
      originalName: record.originalName,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      uploadedAt: record.createdAt,
    };

    const question = await SurveyQuestion.findOne({
      surveyVersionId: submission.surveyVersionId,
      questionKey,
    }).lean();
    if (question) {
      const section = await SurveySection.findById(question.sectionId).lean();
      await StudentResponse.findOneAndUpdate(
        { submissionId: submission._id, questionKey },
        {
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
            answerValue: answerPayload,
            answerLabelsSnapshot: [record.originalName],
            uploadedFileId: record._id,
            answeredAt: new Date(),
          },
        },
        { upsert: true }
      );
    }

    return res.status(201).json(answerPayload);
  } catch (err) {
    next(err);
  }
}

export async function removeSubmissionFile(req, res, next) {
  try {
    const submission = req.submission;
    const { fileId } = req.params;
    const fileDoc = await UploadedFile.findOne({
      _id: fileId,
      submissionId: submission._id,
      status: 'active',
    }).select('+storagePath');

    if (!fileDoc) {
      return res.status(404).json({ error: 'Uploaded file not found.' });
    }

    fileDoc.status = 'deleted';
    await fileDoc.save();
    await removeStoredFile(fileDoc);

    await StudentResponse.deleteOne({
      submissionId: submission._id,
      questionKey: fileDoc.questionKey,
    });

    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function previewSubmissionFile(req, res, next) {
  try {
    const submission = req.submission;
    const { fileId } = req.params;
    const fileDoc = await UploadedFile.findOne({
      _id: fileId,
      submissionId: submission._id,
      status: 'active',
    }).select('+storagePath');

    if (!fileDoc) {
      return res.status(404).json({ error: 'Uploaded file not found.' });
    }

    return streamProtectedMedia(req, res, {
      storageDriver: fileDoc.storageDriver,
      storagePath: fileDoc.storagePath,
      gridfsFileId: fileDoc.gridfsFileId,
      cloudinaryPublicId: fileDoc.cloudinaryPublicId,
      cloudinaryResourceType: fileDoc.cloudinaryResourceType,
      mimeType: fileDoc.mimeType,
      originalName: fileDoc.originalName,
      download: false,
    });
  } catch (err) {
    next(err);
  }
}


export async function uploadGeneralFile(req, res, next) {
  try {
    const submission = req.submission;
    const questionKey = String(req.body?.questionKey || '').trim();
    const file = req.file;

    if (!questionKey) {
      return res.status(400).json({ error: 'questionKey is required.' });
    }
    if (!file) {
      return res.status(400).json({ error: 'Please select a file to upload.' });
    }

    const settings = await SystemSettings.findOne({ key: 'global' }).lean();
    const maxBytes = (settings?.maxFileSizeMB || 10) * 1024 * 1024;
    if (file.size > maxBytes) {
      return res.status(400).json({
        error: `File exceeds maximum allowed size of ${settings?.maxFileSizeMB || 10} MB.`,
      });
    }

    const baseMime = normalizeMimeType(file.mimetype);
    if (!ALLOWED_GENERAL_FILE_MIMES.has(baseMime)) {
      return res.status(400).json({ error: 'Unsupported file type.' });
    }

    const existing = await UploadedFile.find({
      submissionId: submission._id,
      questionKey,
      category: 'file',
      status: 'active',
    }).select('+storagePath');

    for (const old of existing) {
      old.status = 'deleted';
      await old.save();
      await removeStoredFile(old);
    }

    const stored = await saveBufferToStorage({
      category: 'file',
      buffer: file.buffer,
      mimeType: baseMime,
      originalName: file.originalname,
    });

    const record = await UploadedFile.create({
      studentId: submission.studentId,
      submissionId: submission._id,
      questionKey,
      category: 'file',
      originalName: file.originalname || 'attachment',
      storedName: stored.storedName,
      storageDriver: stored.storageDriver,
      storagePath: stored.storagePath,
      gridfsFileId: stored.gridfsFileId,
      cloudinaryPublicId: stored.cloudinaryPublicId || '',
      cloudinaryResourceType: stored.cloudinaryResourceType || 'raw',
      mimeType: baseMime,
      sizeBytes: file.size,
      status: 'active',
    });

    return res.status(201).json({
      fileId: String(record._id),
      originalName: record.originalName,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      uploadedAt: record.createdAt,
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadVoiceRecording(req, res, next) {
  try {
    const submission = req.submission;
    const questionKey = String(req.body?.questionKey || 'q_voice_recording').trim();
    const durationSeconds = Math.max(0, Math.round(Number(req.body?.durationSeconds) || 0));
    const consentGiven = req.body?.consentGiven === 'true' || req.body?.consentGiven === true;
    const file = req.file;

    if (!consentGiven) {
      return res
        .status(400)
        .json({ error: 'Explicit consent is required before uploading a voice recording.' });
    }
    if (!file) {
      return res.status(400).json({ error: 'No audio recording file was received.' });
    }

    const settings = await SystemSettings.findOne({ key: 'global' }).lean();
    const maxAudioMB = settings?.maxAudioSizeMB || 15;
    const maxDuration = settings?.maxRecordingDurationSeconds || 180;

    if (file.size > maxAudioMB * 1024 * 1024) {
      return res
        .status(400)
        .json({ error: `Audio recording exceeds maximum size of ${maxAudioMB} MB.` });
    }

    if (durationSeconds > maxDuration + 5) {
      return res.status(400).json({
        error: `Audio recording duration exceeds the ${maxDuration}-second limit.`,
      });
    }

    const baseMime = normalizeMimeType(file.mimetype);
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      return res.status(400).json({ error: `Unsupported audio format (${baseMime}).` });
    }

    // Replace previous active voice recording for this submission & question
    const existing = await VoiceRecording.find({
      submissionId: submission._id,
      questionKey,
      status: 'active',
    }).select('+storagePath');

    for (const old of existing) {
      old.status = 'deleted';
      await old.save();
      await removeStoredFile(old);
    }

    const stored = await saveBufferToStorage({
      category: 'voice',
      buffer: file.buffer,
      mimeType: baseMime,
      originalName: file.originalname || 'voice-note.webm',
    });

    const voiceDoc = await VoiceRecording.create({
      studentId: submission.studentId,
      submissionId: submission._id,
      questionKey,
      originalName: file.originalname || 'voice-note.webm',
      storedName: stored.storedName,
      storageDriver: stored.storageDriver,
      storagePath: stored.storagePath,
      gridfsFileId: stored.gridfsFileId,
      cloudinaryPublicId: stored.cloudinaryPublicId || '',
      cloudinaryResourceType: stored.cloudinaryResourceType || 'video',
      mimeType: baseMime,
      sizeBytes: file.size,
      durationSeconds,
      consentGiven: true,
      reviewStatus: 'unreviewed',
      status: 'active',
    });

    const answerPayload = {
      voiceRecordingId: String(voiceDoc._id),
      durationSeconds: voiceDoc.durationSeconds,
      sizeBytes: voiceDoc.sizeBytes,
      mimeType: voiceDoc.mimeType,
      uploadedAt: voiceDoc.createdAt,
    };

    const question = await SurveyQuestion.findOne({
      surveyVersionId: submission.surveyVersionId,
      questionKey,
    }).lean();

    if (question) {
      const section = await SurveySection.findById(question.sectionId).lean();
      await StudentResponse.findOneAndUpdate(
        { submissionId: submission._id, questionKey },
        {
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
            answerValue: answerPayload,
            answerLabelsSnapshot: [`Voice recording (${durationSeconds}s)`],
            voiceRecordingId: voiceDoc._id,
            answeredAt: new Date(),
          },
        },
        { upsert: true }
      );
    }

    return res.status(201).json(answerPayload);
  } catch (err) {
    next(err);
  }
}

export async function removeSubmissionVoice(req, res, next) {
  try {
    const submission = req.submission;
    const { voiceId } = req.params;

    const voiceDoc = await VoiceRecording.findOne({
      _id: voiceId,
      submissionId: submission._id,
      status: 'active',
    }).select('+storagePath');

    if (!voiceDoc) {
      return res.status(404).json({ error: 'Voice recording not found.' });
    }

    voiceDoc.status = 'deleted';
    await voiceDoc.save();
    await removeStoredFile(voiceDoc);

    await StudentResponse.deleteOne({
      submissionId: submission._id,
      questionKey: voiceDoc.questionKey,
    });

    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

