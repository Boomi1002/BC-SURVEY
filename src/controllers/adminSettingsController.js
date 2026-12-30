import { SystemSettings } from '../models/SystemSettings.js';
import { Admin } from '../models/Admin.js';
import { SurveySubmission } from '../models/SurveySubmission.js';
import { StudentResponse } from '../models/StudentResponse.js';
import { UploadedFile } from '../models/UploadedFile.js';
import { VoiceRecording } from '../models/VoiceRecording.js';
import { removeStoredFile } from '../services/storageService.js';

export async function getSettings(_req, res, next) {
  try {
    const [settings, admins] = await Promise.all([
      SystemSettings.findOne({ key: 'global' }).lean(),
      Admin.find().select('name email role isActive lastLoginAt createdAt').sort({ createdAt: 1 }).lean(),
    ]);
    res.json({ settings, admins });
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req, res, next) {
  try {
    const updates = {};
    const stringFields = [
      'telegramInviteUrl',
      'telegramCommunityTitle',
      'telegramCommunityDescription',
      'privacyStatement',
    ];
    for (const f of stringFields) {
      if (typeof req.body?.[f] === 'string') {
        updates[f] = req.body[f].trim();
      }
    }

    if (updates.telegramInviteUrl && !/^https?:\/\//i.test(updates.telegramInviteUrl)) {
      return res.status(400).json({ error: 'Telegram invitation URL must start with http:// or https://' });
    }

    const numFields = [
      { key: 'maxRecordingDurationSeconds', min: 15, max: 600 },
      { key: 'maxScreenshotSizeMB', min: 1, max: 25 },
      { key: 'maxAudioSizeMB', min: 1, max: 50 },
      { key: 'maxFileSizeMB', min: 1, max: 50 },
      { key: 'dataRetentionDays', min: 30, max: 3650 },
    ];
    for (const { key, min, max } of numFields) {
      if (req.body?.[key] !== undefined) {
        const val = Number(req.body[key]);
        if (Number.isNaN(val) || val < min || val > max) {
          return res.status(400).json({ error: `${key} must be between ${min} and ${max}.` });
        }
        updates[key] = val;
      }
    }

    if (typeof req.body?.allowAdminAudioDownload === 'boolean') {
      updates.allowAdminAudioDownload = req.body.allowAdminAudioDownload;
    }
    if (typeof req.body?.surveyAcceptingResponses === 'boolean') {
      updates.surveyAcceptingResponses = req.body.surveyAcceptingResponses;
    }

    const settings = await SystemSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: updates },
      { new: true, upsert: true }
    );

    res.json({ settings });
  } catch (err) {
    next(err);
  }
}

export async function createAdminAccount(req, res, next) {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = req.body?.role === 'superadmin' ? 'superadmin' : 'admin';

    if (!name || !email || password.length < 8) {
      return res
        .status(400)
        .json({ error: 'Name, valid email, and password (min 8 chars) are required.' });
    }

    const passwordHash = await Admin.hashPassword(password);
    const created = await Admin.create({ name, email, passwordHash, role, isActive: true });

    res.status(201).json({
      admin: {
        _id: created._id,
        name: created.name,
        email: created.email,
        role: created.role,
        isActive: created.isActive,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function purgeStaleDrafts(req, res, next) {
  try {
    const days = Math.max(1, Number(req.body?.olderThanDays) || 30);
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const stale = await SurveySubmission.find({
      status: 'in_progress',
      updatedAt: { $lt: cutoff },
    }).select('_id');

    const ids = stale.map((s) => s._id);
    if (ids.length === 0) {
      return res.json({ deletedCount: 0 });
    }

    const [files, voices] = await Promise.all([
      UploadedFile.find({ submissionId: { $in: ids } }).select('+storagePath'),
      VoiceRecording.find({ submissionId: { $in: ids } }).select('+storagePath'),
    ]);

    for (const f of files) await removeStoredFile(f);
    for (const v of voices) await removeStoredFile(v);

    await Promise.all([
      StudentResponse.deleteMany({ submissionId: { $in: ids } }),
      UploadedFile.deleteMany({ submissionId: { $in: ids } }),
      VoiceRecording.deleteMany({ submissionId: { $in: ids } }),
      SurveySubmission.deleteMany({ _id: { $in: ids } }),
    ]);

    res.json({ deletedCount: ids.length });
  } catch (err) {
    next(err);
  }
}
