import mongoose from 'mongoose';

const systemSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
      immutable: true,
    },
    telegramInviteUrl: {
      type: String,
      required: true,
      trim: true,
      default: 'https://t.me/student_career_community',
    },
    telegramCommunityTitle: {
      type: String,
      trim: true,
      default: 'Third-Year Career & Skill Development Community',
    },
    telegramCommunityDescription: {
      type: String,
      trim: true,
      default:
        'Stay connected with curated learning roadmaps, skill workshops, placement preparation, and career development opportunities.',
    },
    maxRecordingDurationSeconds: {
      type: Number,
      min: 15,
      max: 600,
      default: 180,
    },
    allowAdminAudioDownload: {
      type: Boolean,
      default: true,
    },
    maxScreenshotSizeMB: {
      type: Number,
      min: 1,
      max: 25,
      default: 5,
    },
    maxAudioSizeMB: {
      type: Number,
      min: 1,
      max: 50,
      default: 15,
    },
    maxFileSizeMB: {
      type: Number,
      min: 1,
      max: 50,
      default: 10,
    },
    surveyAcceptingResponses: {
      type: Boolean,
      default: true,
    },
    dataRetentionDays: {
      type: Number,
      min: 30,
      max: 3650,
      default: 365,
    },
    privacyStatement: {
      type: String,
      trim: true,
      default:
        'Your personal details, screen-time report, and optional voice recording are strictly confidential and accessible only to authorized administrators for career guidance planning.',
    },
  },
  { timestamps: true }
);

export const SystemSettings = mongoose.model('SystemSettings', systemSettingsSchema);
