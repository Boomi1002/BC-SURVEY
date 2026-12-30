import { SurveyVersion } from '../models/SurveyVersion.js';
import { SurveySection } from '../models/SurveySection.js';
import { SurveyQuestion } from '../models/SurveyQuestion.js';
import { SystemSettings } from '../models/SystemSettings.js';

export async function getActiveSurvey(req, res, next) {
  try {
    const settings = await SystemSettings.findOne({ key: 'global' }).lean();
    const version = await SurveyVersion.findOne({ status: 'published' })
      .sort({ versionNumber: -1 })
      .lean();

    if (!version) {
      return res.status(404).json({ error: 'No published survey is currently available.' });
    }

    const [sections, questions] = await Promise.all([
      SurveySection.find({ surveyVersionId: version._id, isEnabled: true })
        .sort({ order: 1 })
        .lean(),
      SurveyQuestion.find({ surveyVersionId: version._id, isEnabled: true })
        .sort({ order: 1 })
        .lean(),
    ]);

    return res.json({
      acceptingResponses: settings?.surveyAcceptingResponses ?? true,
      settings: {
        maxRecordingDurationSeconds: settings?.maxRecordingDurationSeconds ?? 180,
        maxScreenshotSizeMB: settings?.maxScreenshotSizeMB ?? 5,
        maxAudioSizeMB: settings?.maxAudioSizeMB ?? 15,
        maxFileSizeMB: settings?.maxFileSizeMB ?? 10,
        telegramInviteUrl: settings?.telegramInviteUrl || '',
        telegramCommunityTitle: settings?.telegramCommunityTitle || '',
        telegramCommunityDescription: settings?.telegramCommunityDescription || '',
        privacyStatement: settings?.privacyStatement || '',
      },
      survey: {
        _id: version._id,
        versionNumber: version.versionNumber,
        title: version.title,
        description: version.description,
        sections,
        questions,
      },
    });
  } catch (err) {
    next(err);
  }
}
