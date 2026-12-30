import mongoose from 'mongoose';

const studentSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    dateOfBirth: {
      type: Date,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    lastSubmissionAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

studentSchema.index({ fullName: 'text', email: 'text' });
studentSchema.index({ createdAt: -1 });

export const Student = mongoose.model('Student', studentSchema);
