import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
import { config } from '../config.js';
import { ApiError } from '../utils.js';

// Reads one image from the form field named "photo"
export const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
}).single('photo');

const escapeXml = (s) => String(s).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

// 18.545 -> "18/1 32/1 4200/100" (degrees, minutes, seconds)
function toExifDegrees(value) {
  const hundredths = Math.round(Math.abs(value) * 360000);
  return `${Math.floor(hundredths / 360000)}/1 ${Math.floor((hundredths % 360000) / 6000)}/1 ${hundredths % 6000}/100`;
}

// Prints place, GPS and time on the photo, and also saves the GPS inside the file.
export async function geoTagPhoto(file, { title, place, latitude, longitude }) {
  if (!file) throw new ApiError(400, 'Photo is required');
  let photo;
  try {
    const { format } = await sharp(file.buffer).metadata();
    if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error('Unsupported format');
    photo = await sharp(file.buffer, { limitInputPixels: 50_000_000 })
      .rotate().resize({ width: 1280, height: 1280, fit: 'inside' }).jpeg()
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new ApiError(400, 'Photo is not a valid image');
  }
  const { width, height } = photo.info;
  const size = Math.max(12, Math.round(width / 38));
  const bar = Math.min(height, Math.round(size * 5.4));
  const time = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'medium' });
  const lines = [title, place, `Lat ${latitude.toFixed(6)}, Long ${longitude.toFixed(6)}`, `${time} IST`];
  const label = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${bar}">
    <rect width="100%" height="100%" fill="#000" fill-opacity="0.65"/>
    ${lines.map((line, i) => `<text x="${size}" y="${Math.round(size * (1.3 + i * 1.2))}" font-family="Arial, sans-serif"
      font-size="${size}" font-weight="${i ? 'normal' : 'bold'}" fill="${i ? '#fff' : '#fbbf24'}">${escapeXml(line)}</text>`).join('')}
  </svg>`;
  return sharp(photo.data)
    .composite([{ input: Buffer.from(label), top: height - bar, left: 0 }])
    .withExif({ IFD3: {
      GPSLatitudeRef: latitude >= 0 ? 'N' : 'S', GPSLatitude: toExifDegrees(latitude),
      GPSLongitudeRef: longitude >= 0 ? 'E' : 'W', GPSLongitude: toExifDegrees(longitude),
    } })
    .jpeg({ quality: 82 }).toBuffer();
}

export async function savePhoto(buffer) {
  const name = `${crypto.randomUUID()}.jpg`;
  await fs.mkdir(config.uploadDir, { recursive: true });
  await fs.writeFile(path.join(config.uploadDir, name), buffer);
  return name;
}
