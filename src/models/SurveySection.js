import mongoose from 'mongoose';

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

const conditionalLogicSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    combinator: { type: String, enum: ['AND', 'OR'], default: 'AND' },
    rules: { type: [conditionRuleSchema], default: [] },
  },
  { _id: false }
);

const surveySectionSchema = new mongoose.Schema(
  {
    surveyVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveyVersion',
      required: true,
      index: true,
    },
    sectionKey: {
      type: String,
      required: true,
      trim: true,
    },
    order: {
      type: Number,
      required: true,
      default: 0,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    subtitle: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1500,
    },
    screenType: {
      type: String,
      enum: ['standard', 'digital_wellbeing', 'voice_recording'],
      default: 'standard',
    },
    isEnabled: {
      type: Boolean,
      default: true,
    },
    conditionalLogic: {
      type: conditionalLogicSchema,
      default: () => ({ enabled: false, combinator: 'AND', rules: [] }),
    },
  },
  { timestamps: true }
);

surveySectionSchema.index({ surveyVersionId: 1, order: 1 });
surveySectionSchema.index({ surveyVersionId: 1, sectionKey: 1 }, { unique: true });

export const SurveySection = mongoose.model('SurveySection', surveySectionSchema);
