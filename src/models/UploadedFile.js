import mongoose from 'mongoose';

const uploadedFileSchema = new mongoose.Schema(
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
    category: {
      type: String,
      enum: ['screenshot', 'file'],
      default: 'file',
      index: true,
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
      default: 'image',
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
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

uploadedFileSchema.index({ category: 1, status: 1, createdAt: -1 });

export const UploadedFile = mongoose.model('UploadedFile', uploadedFileSchema);
