import { UploadedFile } from '../models/UploadedFile.js';
import { VoiceRecording } from '../models/VoiceRecording.js';
import { StudentResponse } from '../models/StudentResponse.js';
import { SystemSettings } from '../models/SystemSettings.js';
import { removeStoredFile, streamProtectedMedia } from '../services/storageService.js';

export async function listScreenshots(req, res, next) {
  try {
    const category = req.query.category === 'file' ? 'file' : 'screenshot';
    const items = await UploadedFile.find({ category, status: 'active' })
      .populate('studentId', 'fullName email')
      .populate('submissionId', 'status completedAt')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      items: items.map((item) => ({
        _id: item._id,
        category: item.category,
        originalName: item.originalName,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        questionKey: item.questionKey,
        createdAt: item.createdAt,
        student: item.studentId
          ? {
              _id: item.studentId._id,
              fullName: item.studentId.fullName,
              email: item.studentId.email,
            }
          : null,
        submissionStatus: item.submissionId?.status || 'unknown',
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function streamScreenshotOrFile(req, res, next) {
  try {
    const { fileId } = req.params;
    const download = req.query.download === '1';

    const fileDoc = await UploadedFile.findOne({ _id: fileId, status: 'active' }).select(
      '+storagePath'
    );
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
      download,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteUploadedFile(req, res, next) {
  try {
    const { fileId } = req.params;
    const fileDoc = await UploadedFile.findOne({ _id: fileId, status: 'active' }).select(
      '+storagePath'
    );
    if (!fileDoc) {
      return res.status(404).json({ error: 'Uploaded file not found.' });
    }

    fileDoc.status = 'deleted';
    await fileDoc.save();
    await removeStoredFile(fileDoc);
    await StudentResponse.updateMany(
      { uploadedFileId: fileDoc._id },
      { $set: { answerValue: null, answerLabelsSnapshot: ['[Removed by admin]'], uploadedFileId: null } }
    );

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function listVoiceRecordings(req, res, next) {
  try {
    const reviewStatus = req.query.reviewStatus;
    const filter = { status: 'active' };
    if (reviewStatus && ['unreviewed', 'reviewed', 'needs_followup'].includes(reviewStatus)) {
      filter.reviewStatus = reviewStatus;
    }

    const [items, settings] = await Promise.all([
      VoiceRecording.find(filter)
        .populate('studentId', 'fullName email')
        .populate('submissionId', 'status completedAt')
        .sort({ createdAt: -1 })
        .lean(),
      SystemSettings.findOne({ key: 'global' }).lean(),
    ]);

    res.json({
      allowAdminAudioDownload: settings?.allowAdminAudioDownload ?? true,
      items: items.map((v) => ({
        _id: v._id,
        originalName: v.originalName,
        mimeType: v.mimeType,
        sizeBytes: v.sizeBytes,
        durationSeconds: v.durationSeconds,
        consentGiven: v.consentGiven,
        reviewStatus: v.reviewStatus,
        adminNotes: v.adminNotes || '',
        createdAt: v.createdAt,
        student: v.studentId
          ? {
              _id: v.studentId._id,
              fullName: v.studentId.fullName,
              email: v.studentId.email,
            }
          : null,
        submissionId: v.submissionId?._id || null,
        submissionStatus: v.submissionId?.status || 'unknown',
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function streamVoiceRecording(req, res, next) {
  try {
    const { voiceId } = req.params;
    const download = req.query.download === '1';

    if (download) {
      const settings = await SystemSettings.findOne({ key: 'global' }).lean();
      if (settings && settings.allowAdminAudioDownload === false) {
        return res
          .status(403)
          .json({ error: 'Audio downloads are disabled in system security settings.' });
      }
    }

    const voiceDoc = await VoiceRecording.findOne({ _id: voiceId, status: 'active' }).select(
      '+storagePath'
    );
    if (!voiceDoc) {
      return res.status(404).json({ error: 'Voice recording not found.' });
    }

    return streamProtectedMedia(req, res, {
      storageDriver: voiceDoc.storageDriver,
      storagePath: voiceDoc.storagePath,
      gridfsFileId: voiceDoc.gridfsFileId,
      cloudinaryPublicId: voiceDoc.cloudinaryPublicId,
      cloudinaryResourceType: voiceDoc.cloudinaryResourceType,
      mimeType: voiceDoc.mimeType,
      originalName: voiceDoc.originalName,
      download,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateVoiceRecording(req, res, next) {
  try {
    const { voiceId } = req.params;
    const reviewStatus = req.body?.reviewStatus;
    const adminNotes = req.body?.adminNotes;

    const voiceDoc = await VoiceRecording.findOne({ _id: voiceId, status: 'active' });
    if (!voiceDoc) {
      return res.status(404).json({ error: 'Voice recording not found.' });
    }

    if (reviewStatus && ['unreviewed', 'reviewed', 'needs_followup'].includes(reviewStatus)) {
      voiceDoc.reviewStatus = reviewStatus;
    }
    if (typeof adminNotes === 'string') {
      voiceDoc.adminNotes = adminNotes.trim().slice(0, 1000);
    }

    await voiceDoc.save();
    res.json({
      _id: voiceDoc._id,
      reviewStatus: voiceDoc.reviewStatus,
      adminNotes: voiceDoc.adminNotes,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteVoiceRecording(req, res, next) {
  try {
    const { voiceId } = req.params;
    const voiceDoc = await VoiceRecording.findOne({ _id: voiceId, status: 'active' }).select(
      '+storagePath'
    );
    if (!voiceDoc) {
      return res.status(404).json({ error: 'Voice recording not found.' });
    }

    voiceDoc.status = 'deleted';
    await voiceDoc.save();
    await removeStoredFile(voiceDoc);
    await StudentResponse.updateMany(
      { voiceRecordingId: voiceDoc._id },
      {
        $set: {
          answerValue: null,
          answerLabelsSnapshot: ['[Recording deleted by admin]'],
          voiceRecordingId: null,
        },
      }
    );

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
