import mongoose from 'mongoose';

export const QUESTION_TYPES = [
  'single_choice',
  'multiple_choice',
  'text',
  'long_text',
  'number',
  'date',
  'dropdown',
  'rating',
  'file_upload',
  'image_upload',
  'audio_recording',
  'time_duration',
];

const optionSchema = new mongoose.Schema(
  {
    optionId: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true, maxlength: 240 },
    value: { type: String, required: true, trim: true, maxlength: 240 },
    order: { type: Number, default: 0 },
    isEnabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const conditionRuleSchema = new mongoose.Schema(
  {
    sourceQuestionKey: { type: String, required: true, trim: true },
    operator: {
      type: String,
      enum: [
        'equals',
        'not_equals',
        'contains',
        'not_contains',
        'in',
        'is_empty',
        'is_not_empty',
        'gt',
        'lt',
      ],
      required: true,
    },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const surveyQuestionSchema = new mongoose.Schema(
  {
    surveyVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveyVersion',
      required: true,
      index: true,
    },
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveySection',
      required: true,
      index: true,
    },
    sectionKey: {
      type: String,
      required: true,
      trim: true,
    },
    questionKey: {
      type: String,
      required: true,
      trim: true,
    },
    order: {
      type: Number,
      required: true,
      default: 0,
    },
    groupLabel: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1200,
    },
    placeholder: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
    type: {
      type: String,
      enum: QUESTION_TYPES,
      required: true,
    },
    isRequired: {
      type: Boolean,
      default: false,
    },
    isEnabled: {
      type: Boolean,
      default: true,
    },
    options: {
      type: [optionSchema],
      default: [],
    },
    validation: {
      min: { type: Number, default: null },
      max: { type: Number, default: null },
      minLength: { type: Number, default: null },
      maxLength: { type: Number, default: 2000 },
      allowedMimeTypes: { type: [String], default: [] },
      maxFileSizeMB: { type: Number, default: null },
      ratingMin: { type: Number, default: 1 },
      ratingMax: { type: Number, default: 5 },
      ratingMinLabel: { type: String, default: 'Low' },
      ratingMaxLabel: { type: String, default: 'High' },
      helpInstructions: { type: [String], default: [] },
      privacyReminder: { type: String, default: '' },
      suggestedPrompts: { type: [String], default: [] },
    },
    conditionalLogic: {
      enabled: { type: Boolean, default: false },
      combinator: { type: String, enum: ['AND', 'OR'], default: 'AND' },
      rules: { type: [conditionRuleSchema], default: [] },
    },
    analyticsTag: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
  },
  { timestamps: true }
);

surveyQuestionSchema.index({ surveyVersionId: 1, sectionId: 1, order: 1 });
surveyQuestionSchema.index({ surveyVersionId: 1, questionKey: 1 }, { unique: true });

export const SurveyQuestion = mongoose.model('SurveyQuestion', surveyQuestionSchema);
