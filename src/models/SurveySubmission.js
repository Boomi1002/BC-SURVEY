import mongoose from 'mongoose';

const surveySubmissionSchema = new mongoose.Schema(
  {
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
      index: true,
    },
    surveyVersionNumber: {
      type: Number,
      required: true,
    },
    sessionToken: {
      type: String,
      required: true,
      select: false,
    },
    status: {
      type: String,
      enum: ['in_progress', 'completed'],
      default: 'in_progress',
      index: true,
    },
    currentSectionKey: {
      type: String,
      default: '',
    },
    answeredCount: {
      type: Number,
      default: 0,
    },
    totalApplicableQuestions: {
      type: Number,
      default: 0,
    },
    completionPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    telegramJoinClicked: {
      type: Boolean,
      default: false,
      index: true,
    },
    telegramJoinClickedAt: {
      type: Date,
      default: null,
    },
    telegramMembershipVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    telegramVerifiedAt: {
      type: Date,
      default: null,
    },
    telegramNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400,
    },
  },
  { timestamps: true }
);

surveySubmissionSchema.index({ studentId: 1, createdAt: -1 });
surveySubmissionSchema.index({ status: 1, completedAt: -1 });

export const SurveySubmission = mongoose.model('SurveySubmission', surveySubmissionSchema);
