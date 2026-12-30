import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { Readable } from 'stream';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

const DIRS = {
  screenshot: path.join(env.storageRoot, 'screenshots'),
  file: path.join(env.storageRoot, 'files'),
  voice: path.join(env.storageRoot, 'voice'),
};

const GRIDFS_BUCKET_NAME = 'stu_survey_media';

function ensureCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are required.'
    );
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

function getGridFSBucket() {
  if (!mongoose.connection?.db) {
    throw new Error('Database connection is not ready for GridFS storage.');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: GRIDFS_BUCKET_NAME,
  });
}

export async function ensureStorageDirs() {
  await Promise.all(Object.values(DIRS).map((dir) => fsp.mkdir(dir, { recursive: true })));
}

export function getCategoryDir(category) {
  return DIRS[category] || DIRS.file;
}

export function detectImageSignature(buffer) {
  if (!buffer || buffer.length < 4) return null;
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

export function normalizeMimeType(mimeType = '') {
  return mimeType.split(';')[0].trim().toLowerCase();
}

export function extensionFromMime(mimeType, fallbackName = '') {
  const base = normalizeMimeType(mimeType);
  const map = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'audio/webm': '.webm',
    'video/webm': '.webm',
    'audio/ogg': '.ogg',
    'audio/mp4': '.m4a',
    'audio/mpeg': '.mp3',
    'audio/wav': '.wav',
    'audio/x-wav': '.wav',
    'application/pdf': '.pdf',
    'text/plain': '.txt',
    'text/csv': '.csv',
    'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  };
  if (map[base]) return map[base];
  const ext = path.extname(fallbackName || '').toLowerCase();
  return /^[a-z0-9.]{1,8}$/.test(ext) ? ext : '.bin';
}

export async function saveBufferToStorage({
  category,
  buffer,
  mimeType,
  originalName,
  driver = env.storageDriver,
}) {
  const ext = extensionFromMime(mimeType, originalName);
  const uuid = crypto.randomUUID();
  const storedName = `${uuid}${ext}`;

  if (driver === 'cloudinary') {
    ensureCloudinaryConfigured();
    const resourceType =
      category === 'voice' ? 'video' : category === 'screenshot' ? 'image' : 'auto';

    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `stu-survey/${category}`,
          public_id: uuid,
          resource_type: resourceType,
          type: 'authenticated',
          overwrite: true,
        },
        (err, res) => {
          if (err) reject(err);
          else resolve(res);
        }
      );
      uploadStream.end(buffer);
    });

    return {
      storageDriver: 'cloudinary',
      storedName,
      storagePath: '',
      gridfsFileId: null,
      cloudinaryPublicId: result.public_id,
      cloudinaryResourceType: result.resource_type || resourceType,
    };
  }

  if (driver === 'gridfs') {
    const bucket = getGridFSBucket();
    const uploadStream = bucket.openUploadStream(storedName, {
      contentType: mimeType,
      metadata: { category, originalName, mimeType },
    });

    await new Promise((resolve, reject) => {
      uploadStream.on('error', reject);
      uploadStream.on('finish', resolve);
      uploadStream.end(buffer);
    });

    return {
      storageDriver: 'gridfs',
      storedName,
      storagePath: '',
      gridfsFileId: uploadStream.id,
      cloudinaryPublicId: '',
      cloudinaryResourceType: '',
    };
  }

  await ensureStorageDirs();
  const dir = getCategoryDir(category);
  const storagePath = path.join(dir, storedName);
  await fsp.writeFile(storagePath, buffer);
  return {
    storageDriver: 'local',
    storedName,
    storagePath,
    gridfsFileId: null,
    cloudinaryPublicId: '',
    cloudinaryResourceType: '',
  };
}

export async function removeStoredFile(fileRecordOrPath) {
  if (!fileRecordOrPath) return;

  if (typeof fileRecordOrPath === 'string') {
    try {
      await fsp.unlink(fileRecordOrPath);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.warn('[Storage] Failed to remove file:', fileRecordOrPath, err.message);
      }
    }
    return;
  }

  const {
    storageDriver,
    storagePath,
    gridfsFileId,
    cloudinaryPublicId,
    cloudinaryResourceType,
  } = fileRecordOrPath;

  if (storageDriver === 'cloudinary' && cloudinaryPublicId) {
    try {
      ensureCloudinaryConfigured();
      await cloudinary.uploader.destroy(cloudinaryPublicId, {
        resource_type: cloudinaryResourceType || 'image',
        type: 'authenticated',
        invalidate: true,
      });
    } catch (err) {
      console.warn('[Storage] Failed to delete Cloudinary asset:', cloudinaryPublicId, err.message);
    }
    return;
  }

  if (storageDriver === 'gridfs' && gridfsFileId) {
    try {
      const bucket = getGridFSBucket();
      await bucket.delete(new mongoose.Types.ObjectId(gridfsFileId));
    } catch (err) {
      if (!String(err.message || '').includes('File not found')) {
        console.warn('[Storage] Failed to delete GridFS file:', gridfsFileId, err.message);
      }
    }
    return;
  }

  if (storagePath) {
    await removeStoredFile(storagePath);
  }
}

export async function streamProtectedMedia(
  req,
  res,
  {
    storageDriver = 'local',
    storagePath,
    gridfsFileId,
    cloudinaryPublicId,
    cloudinaryResourceType,
    mimeType,
    originalName,
    download = false,
  }
) {
  const safeFilename = (originalName || 'media').replace(/["\r\n]/g, '_');

  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    download ? `attachment; filename="${safeFilename}"` : `inline; filename="${safeFilename}"`
  );

  if (storageDriver === 'cloudinary' && cloudinaryPublicId) {
    ensureCloudinaryConfigured();
    const resType = cloudinaryResourceType || 'image';
    const ext = path.extname(safeFilename).replace('.', '') || '';

    const signedDeliveryUrl = cloudinary.url(cloudinaryPublicId, {
      resource_type: resType,
      type: 'authenticated',
      sign_url: true,
      secure: true,
      ...(ext && resType !== 'raw' ? { format: ext } : {}),
    });

    const upstreamHeaders = {};
    if (req.headers.range && !download) {
      upstreamHeaders.Range = req.headers.range;
    }

    let upstream = await fetch(signedDeliveryUrl, { headers: upstreamHeaders });

    // Fallback to authenticated API download URL if direct CDN delivery returns 401/404
    if (!upstream.ok && upstream.status !== 206) {
      const apiDownloadUrl = cloudinary.utils.private_download_url(cloudinaryPublicId, ext, {
        resource_type: resType,
        type: 'authenticated',
        expires_at: Math.floor(Date.now() / 1000) + 300,
      });
      upstream = await fetch(apiDownloadUrl, { headers: upstreamHeaders });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(404).json({ error: 'Media asset not found in Cloudinary.' });
    }

    res.status(upstream.status);
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    const acceptRanges = upstream.headers.get('accept-ranges');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

    if (upstream.body) {
      Readable.fromWeb(upstream.body).pipe(res);
    } else {
      res.end();
    }
    return;
  }

  if (storageDriver === 'gridfs' && gridfsFileId) {
    const bucket = getGridFSBucket();
    const objId = new mongoose.Types.ObjectId(gridfsFileId);
    const files = await bucket.find({ _id: objId }).toArray();
    if (!files || files.length === 0) {
      return res.status(404).json({ error: 'Media file not found in database storage.' });
    }
    const total = files[0].length;
    const range = req.headers.range;

    if (range && !download) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : total - 1;

      if (Number.isNaN(start) || start >= total || end >= total || start > end) {
        res.setHeader('Content-Range', `bytes */${total}`);
        return res.status(416).end();
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': mimeType || 'application/octet-stream',
      });
      bucket.openDownloadStream(objId, { start, end: end + 1 }).pipe(res);
      return;
    }

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Length', total);
    bucket.openDownloadStream(objId).pipe(res);
    return;
  }

  if (!storagePath || !fs.existsSync(storagePath)) {
    return res.status(404).json({ error: 'Media file not found on disk.' });
  }

  const stat = await fsp.stat(storagePath);
  const total = stat.size;
  const range = req.headers.range;

  if (range && !download) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : total - 1;

    if (Number.isNaN(start) || start >= total || end >= total || start > end) {
      res.setHeader('Content-Range', `bytes */${total}`);
      return res.status(416).end();
    }

    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mimeType || 'application/octet-stream',
    });
    fs.createReadStream(storagePath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', total);
  fs.createReadStream(storagePath).pipe(res);
}
