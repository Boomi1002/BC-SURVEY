import mongoose from 'mongoose';

const voiceRecordingSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      index: true,
    },
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveySubmission',
      required: true,
      index: true,
    },
    questionKey: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    storedName: {
      type: String,
      required: true,
      trim: true,
    },
    storageDriver: {
      type: String,
      enum: ['local', 'gridfs', 'cloudinary'],
      default: 'local',
    },
    storagePath: {
      type: String,
      default: '',
      select: false,
    },
    gridfsFileId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    cloudinaryPublicId: {
      type: String,
      default: '',
    },
    cloudinaryResourceType: {
      type: String,
      default: 'video',
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    consentGiven: {
      type: Boolean,
      required: true,
      default: false,
    },
    reviewStatus: {
      type: String,
      enum: ['unreviewed', 'reviewed', 'needs_followup'],
      default: 'unreviewed',
      index: true,
    },
    adminNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['active', 'deleted'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true }
);

voiceRecordingSchema.index({ status: 1, createdAt: -1 });

export const VoiceRecording = mongoose.model('VoiceRecording', voiceRecordingSchema);
