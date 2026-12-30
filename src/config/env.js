import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(serverRoot, '.env') });

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/stu_survey_platform',
  jwtSecret: process.env.JWT_SECRET || 'dev_fallback_secret_change_in_production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  adminSeedEmail: (process.env.ADMIN_SEED_EMAIL || 'admin@campuscareer.edu').toLowerCase(),
  adminSeedPassword: process.env.ADMIN_SEED_PASSWORD || 'Admin@2026!ChangeMe',
  adminSeedName: process.env.ADMIN_SEED_NAME || 'Lead Career Administrator',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  telegramInviteUrl: process.env.TELEGRAM_INVITE_URL || 'https://t.me/student_career_community',
  maxRecordingDurationSeconds: Number(process.env.MAX_RECORDING_DURATION_SECONDS) || 180,
  maxScreenshotSizeMB: Number(process.env.MAX_SCREENSHOT_SIZE_MB) || 5,
  maxAudioSizeMB: Number(process.env.MAX_AUDIO_SIZE_MB) || 15,
  maxFileSizeMB: Number(process.env.MAX_FILE_SIZE_MB) || 10,
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  storageDriver:
    process.env.STORAGE_DRIVER ||
    (process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
      ? 'cloudinary'
      : process.env.NODE_ENV === 'production' ||
          Boolean(process.env.RENDER) ||
          (process.env.MONGODB_URI || '').startsWith('mongodb+srv://')
        ? 'gridfs'
        : 'local'),
  storageRoot: path.join(serverRoot, 'storage'),
  clientDistPath: path.resolve(serverRoot, '..', 'client', 'dist'),
};
