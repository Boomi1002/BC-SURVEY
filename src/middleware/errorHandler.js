import multer from 'multer';

export class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Uploaded file exceeds the allowed size limit.' });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  if (err?.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Invalid data provided.';
    return res.status(400).json({ error: firstMsg });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid identifier format.' });
  }

  if (err?.code === 11000) {
    return res.status(409).json({ error: 'Duplicate record conflict.' });
  }

  const status = err?.status || 500;
  const message = status >= 500 ? 'Internal server error.' : err.message;
  if (status >= 500) {
    console.error('[Server Error]', err);
  }
  return res.status(status).json({
    error: message,
    ...(err?.details ? { details: err.details } : {}),
  });
}
