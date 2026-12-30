import mongoose from 'mongoose';

const studentResponseSchema = new mongoose.Schema(
  {
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveySubmission',
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      index: true,
    },
    surveyVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveyVersion',
      required: true,
    },
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveySection',
      required: true,
    },
    sectionKey: {
      type: String,
      required: true,
      trim: true,
    },
    sectionTitleSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveyQuestion',
      required: true,
    },
    questionKey: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    questionTitleSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    questionTypeSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    analyticsTagSnapshot: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    answerValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    answerLabelsSnapshot: {
      type: [String],
      default: [],
    },
    uploadedFileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UploadedFile',
      default: null,
    },
    voiceRecordingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VoiceRecording',
      default: null,
    },
    answeredAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

studentResponseSchema.index({ submissionId: 1, questionKey: 1 }, { unique: true });
studentResponseSchema.index({ questionKey: 1, analyticsTagSnapshot: 1 });

export const StudentResponse = mongoose.model('StudentResponse', studentResponseSchema);
