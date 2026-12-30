import multer from 'multer';

// Memory storage up to an upper safe ceiling (50MB); per-route handlers enforce exact SystemSettings limits.
export const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 1,
  },
});
