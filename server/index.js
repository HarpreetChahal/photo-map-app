import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import exifr from 'exifr';
import { getDb } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, 'uploads');
const execFileAsync = promisify(execFile);
fs.mkdirSync(uploadsDir, { recursive: true });

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(',') || true }));
app.use(express.json());
app.use('/uploads', express.static(uploadsDir));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const safeBase = path
      .parse(file.originalname)
      .name
      .replace(/[^a-zA-Z0-9-_]/g, '_')
      .slice(0, 60);
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${Date.now()}-${safeBase}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image uploads are allowed.'));
    }
    cb(null, true);
  },
});

function toFiniteNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toIsoTimestamp(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function isUnknownFileFormatError(error) {
  return error?.message?.includes('Unknown file format');
}

function shouldGeneratePreview(file) {
  const extension = path.extname(file.originalname || file.filename || '').toLowerCase();
  return (
    file.mimetype === 'image/heic'
    || file.mimetype === 'image/heif'
    || extension === '.heic'
    || extension === '.heif'
  );
}

function getPreviewFileName(fileName) {
  return `${fileName}.preview.jpg`;
}

function getPreviewPath(fileName) {
  return path.join(uploadsDir, getPreviewFileName(fileName));
}

async function generateBrowserPreview(file) {
  if (process.platform !== 'darwin' || !shouldGeneratePreview(file)) return null;

  const previewPath = getPreviewPath(file.filename);

  try {
    await execFileAsync('/usr/bin/sips', ['-s', 'format', 'jpeg', file.path, '--out', previewPath]);
    return fs.existsSync(previewPath) ? previewPath : null;
  } catch {
    return null;
  }
}

async function readMdlsAttribute(filePath, attribute) {
  const { stdout } = await execFileAsync('/usr/bin/mdls', [
    '-raw',
    '-nullMarker',
    'null',
    '-name',
    attribute,
    filePath,
  ]);

  const value = stdout.trim();
  return value === 'null' ? null : value;
}

async function extractMetadataFromMdls(filePath) {
  if (process.platform !== 'darwin') return null;

  try {
    const [latitude, longitude, altitude, takenAt] = await Promise.all([
      readMdlsAttribute(filePath, 'kMDItemLatitude'),
      readMdlsAttribute(filePath, 'kMDItemLongitude'),
      readMdlsAttribute(filePath, 'kMDItemAltitude'),
      readMdlsAttribute(filePath, 'kMDItemContentCreationDate'),
    ]);

    return {
      latitude: toFiniteNumber(latitude),
      longitude: toFiniteNumber(longitude),
      altitude: toFiniteNumber(altitude),
      takenAt: toIsoTimestamp(takenAt),
    };
  } catch {
    return null;
  }
}

async function extractTakenAt(filePath) {
  try {
    const exif = await exifr.parse(filePath, ['DateTimeOriginal', 'CreateDate', 'ModifyDate']);
    return toIsoTimestamp(exif?.DateTimeOriginal || exif?.CreateDate || exif?.ModifyDate);
  } catch {
    return null;
  }
}

async function extractPhotoMetadata(filePath) {
  let gps;

  try {
    gps = await exifr.gps(filePath);
  } catch (error) {
    if (!isUnknownFileFormatError(error)) throw error;
  }

  const latitude = toFiniteNumber(gps?.latitude);
  const longitude = toFiniteNumber(gps?.longitude);

  if (latitude !== null && longitude !== null) {
    return {
      latitude,
      longitude,
      altitude: toFiniteNumber(gps?.altitude),
      takenAt: await extractTakenAt(filePath),
    };
  }

  let metadata;

  try {
    metadata = await exifr.parse(filePath, true);
  } catch (error) {
    if (!isUnknownFileFormatError(error)) throw error;
  }

  if (!metadata) {
    return await extractMetadataFromMdls(filePath);
  }

  const extracted = {
    latitude: toFiniteNumber(metadata?.latitude ?? metadata?.gps?.latitude ?? metadata?.GPSLatitude),
    longitude: toFiniteNumber(metadata?.longitude ?? metadata?.gps?.longitude ?? metadata?.GPSLongitude),
    altitude: toFiniteNumber(metadata?.altitude ?? metadata?.gps?.altitude ?? metadata?.GPSAltitude),
    takenAt: toIsoTimestamp(
      metadata?.DateTimeOriginal
      || metadata?.CreateDate
      || metadata?.ModifyDate
      || metadata?.DateTimeDigitized
    ),
  };

  if (extracted.latitude !== null && extracted.longitude !== null) {
    return extracted;
  }

  return await extractMetadataFromMdls(filePath) || extracted;
}

function serializePhoto(photo) {
  const previewPath = getPreviewPath(photo.file_name);
  const previewUrl = fs.existsSync(previewPath)
    ? `/uploads/${getPreviewFileName(photo.file_name)}`
    : null;

  return {
    id: photo.id,
    originalName: photo.original_name,
    fileName: photo.file_name,
    mimeType: photo.mime_type,
    fileSize: photo.file_size,
    latitude: photo.latitude,
    longitude: photo.longitude,
    altitude: photo.altitude,
    takenAt: photo.taken_at,
    createdAt: photo.created_at,
    imageUrl: `/uploads/${photo.file_name}`,
    previewUrl,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'photo-map-server',
    endpoints: ['/api/health', '/api/photos'],
  });
});

app.get('/api/photos', async (_req, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all('SELECT * FROM photos ORDER BY COALESCE(taken_at, created_at) DESC');
    res.json(rows.map(serializePhoto));
  } catch (error) {
    next(error);
  }
});

app.post('/api/photos', upload.array('photos', 20), async (req, res, next) => {
  const files = req.files || [];

  if (!files.length) {
    return res.status(400).json({ error: 'Please upload at least one image.' });
  }

  const saved = [];
  const rejected = [];

  try {
    const db = await getDb();

    for (const file of files) {
      try {
        const metadata = await extractPhotoMetadata(file.path);

        if (metadata.latitude === null || metadata.longitude === null) {
          rejected.push({
            originalName: file.originalname,
            reason: 'Missing GPS coordinates in supported image metadata.',
          });
          fs.unlinkSync(file.path);
          continue;
        }

        await generateBrowserPreview(file);

        const result = await db.run(
          `INSERT INTO photos (
            original_name,
            file_name,
            mime_type,
            file_size,
            latitude,
            longitude,
            altitude,
            taken_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            file.originalname,
            file.filename,
            file.mimetype,
            file.size,
            metadata.latitude,
            metadata.longitude,
            metadata.altitude,
            metadata.takenAt,
          ]
        );

        const row = await db.get('SELECT * FROM photos WHERE id = ?', result.lastID);
        saved.push(serializePhoto(row));
      } catch (error) {
        rejected.push({
          originalName: file.originalname,
          reason: error.message || 'Could not read EXIF metadata.',
        });
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      }
    }

    res.status(201).json({ saved, rejected });
  } catch (error) {
    next(error);
  }
});

app.delete('/api/photos/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const photo = await db.get('SELECT * FROM photos WHERE id = ?', req.params.id);

    if (!photo) {
      return res.status(404).json({ error: 'Photo not found.' });
    }

    await db.run('DELETE FROM photos WHERE id = ?', req.params.id);
    const filePath = path.join(uploadsDir, photo.file_name);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    const previewPath = getPreviewPath(photo.file_name);
    if (fs.existsSync(previewPath)) fs.unlinkSync(previewPath);

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  const status = error?.message?.includes('Only image uploads') ? 400 : 500;
  res.status(status).json({ error: error.message || 'Unexpected server error.' });
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
