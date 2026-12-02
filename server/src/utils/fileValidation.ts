import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { AudioFormat } from '@prisma/client';
import { fileTypeFromBuffer, fileTypeFromFile } from 'file-type';
import { parseFile } from 'music-metadata';
import { env } from '../config/env.js';
import { BadRequestError } from './errors.js';

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.flac', '.m4a']);

const MIME_TO_FORMAT: Record<string, { format: AudioFormat; ext: string }> = {
  'audio/mpeg': { format: AudioFormat.MP3, ext: 'mp3' },
  'audio/mp3': { format: AudioFormat.MP3, ext: 'mp3' },
  'audio/vnd.wave': { format: AudioFormat.WAV, ext: 'wav' },
  'audio/wav': { format: AudioFormat.WAV, ext: 'wav' },
  'audio/wave': { format: AudioFormat.WAV, ext: 'wav' },
  'audio/x-wav': { format: AudioFormat.WAV, ext: 'wav' },
  'audio/flac': { format: AudioFormat.FLAC, ext: 'flac' },
  'audio/x-flac': { format: AudioFormat.FLAC, ext: 'flac' },
  'audio/mp4': { format: AudioFormat.M4A, ext: 'm4a' },
  'audio/x-m4a': { format: AudioFormat.M4A, ext: 'm4a' },
  'video/mp4': { format: AudioFormat.M4A, ext: 'm4a' },
};

const ALLOWED_IMAGE_MIMES: Record<string, { ext: 'jpg' | 'png' | 'webp'; mime: string }> = {
  'image/jpeg': { ext: 'jpg', mime: 'image/jpeg' },
  'image/png': { ext: 'png', mime: 'image/png' },
  'image/webp': { ext: 'webp', mime: 'image/webp' },
};

const MAX_IMAGE_DIMENSION = 4096;
const MAX_IMAGE_PIXELS = 16_777_216; // 4096 x 4096 anti-decompression-bomb guard
export const MAX_DATA_URI_IMAGE_BYTES = 256 * 1024; // 256 KB

function extractImageDimensions(
  buffer: Buffer,
  ext: 'jpg' | 'png' | 'webp'
): { width: number; height: number } | null {
  try {
    if (ext === 'png' && buffer.length >= 24) {
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      return { width, height };
    }
    if (ext === 'jpg' && buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) break;
        const marker = buffer[offset + 1];
        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          const height = buffer.readUInt16BE(offset + 5);
          const width = buffer.readUInt16BE(offset + 7);
          return { width, height };
        }
        const segLen = buffer.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
    if (ext === 'webp' && buffer.length >= 30 && buffer.toString('ascii', 0, 4) === 'RIFF') {
      const chunk = buffer.toString('ascii', 12, 16);
      if (chunk === 'VP8X' && buffer.length >= 30) {
        const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
        const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
        return { width, height };
      }
      if (chunk === 'VP8 ' && buffer.length >= 30) {
        const width = buffer.readUInt16LE(26) & 0x3fff;
        const height = buffer.readUInt16LE(28) & 0x3fff;
        return { width, height };
      }
      if (chunk === 'VP8L' && buffer.length >= 25) {
        const bits = buffer.readUInt32LE(21);
        const width = (bits & 0x3fff) + 1;
        const height = ((bits >> 14) & 0x3fff) + 1;
        return { width, height };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export interface ExtractedAudioMetadata {
  title: string;
  artist: string;
  originalAlbumTitle: string | null;
  albumArtist: string | null;
  duration: number;
  format: AudioFormat;
  ext: string;
  bitrate: number | null;
  sampleRate: number | null;
  fileSize: number;
  checksum: string;
  embeddedArtwork: { buffer: Buffer; ext: 'jpg' | 'png' | 'webp' } | null;
}

export function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

function fallbackTitleFromFilename(originalFilename: string): string {
  const base = path.basename(originalFilename, path.extname(originalFilename));
  const cleaned = base.replace(/[_]+/g, ' ').trim();
  return cleaned || 'Untitled Track';
}

async function detectAudioSignature(
  filePath: string
): Promise<{ format: AudioFormat; ext: string } | null> {
  const detected = await fileTypeFromFile(filePath);
  if (detected && MIME_TO_FORMAT[detected.mime]) {
    return MIME_TO_FORMAT[detected.mime];
  }

  // Fallback magic-byte check for valid MP3 / WAV / FLAC / M4A frames
  const fd = await fsPromises.open(filePath, 'r');
  try {
    const header = Buffer.alloc(16);
    const { bytesRead } = await fd.read(header, 0, 16, 0);
    if (bytesRead < 4) return null;

    // ID3v2 header ("ID3") or MPEG Audio Frame Sync (0xFF 0xE0+)
    if (
      (header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33) ||
      (header[0] === 0xff && (header[1] & 0xe0) === 0xe0)
    ) {
      return { format: AudioFormat.MP3, ext: 'mp3' };
    }
    // RIFF....WAVE
    if (
      bytesRead >= 12 &&
      header.toString('ascii', 0, 4) === 'RIFF' &&
      header.toString('ascii', 8, 12) === 'WAVE'
    ) {
      return { format: AudioFormat.WAV, ext: 'wav' };
    }
    // fLaC
    if (header.toString('ascii', 0, 4) === 'fLaC') {
      return { format: AudioFormat.FLAC, ext: 'flac' };
    }
    // ISO Base Media / M4A ("ftyp" at offset 4)
    if (bytesRead >= 12 && header.toString('ascii', 4, 8) === 'ftyp') {
      return { format: AudioFormat.M4A, ext: 'm4a' };
    }
  } finally {
    await fd.close();
  }

  return null;
}

export async function validateImageBuffer(
  buffer: Buffer,
  maxBytes = env.MAX_COVER_SIZE_MB * 1024 * 1024
): Promise<{ ext: 'jpg' | 'png' | 'webp'; mime: string }> {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestError('File ảnh bìa rỗng.');
  }
  if (buffer.length > maxBytes) {
    throw new BadRequestError(`Ảnh bìa vượt quá giới hạn ${env.MAX_COVER_SIZE_MB} MB.`);
  }

  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_IMAGE_MIMES[detected.mime]) {
    throw new BadRequestError(
      'Định dạng ảnh bìa không hợp lệ. Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP thực.'
    );
  }

  const info = ALLOWED_IMAGE_MIMES[detected.mime];
  const dims = extractImageDimensions(buffer, info.ext);
  if (
    dims &&
    (dims.width <= 0 ||
      dims.height <= 0 ||
      dims.width > MAX_IMAGE_DIMENSION ||
      dims.height > MAX_IMAGE_DIMENSION ||
      dims.width * dims.height > MAX_IMAGE_PIXELS)
  ) {
    throw new BadRequestError(
      `Kích thước pixel ảnh vượt quá giới hạn an toàn (tối đa ${MAX_IMAGE_DIMENSION}x${MAX_IMAGE_DIMENSION}).`
    );
  }

  return info;
}

const DATA_URI_IMAGE_REGEX = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;

/**
 * Strictly validates an inline image Data URI (FIND-003):
 * - Rejects SVG, external URLs, arbitrary schemes, and oversized payloads (>256KB decoded)
 * - Decodes base64 and verifies REAL magic bytes, MIME match, and pixel dimensions.
 */
export async function validateDataUriImage(dataUri: string): Promise<string> {
  const match = DATA_URI_IMAGE_REGEX.exec(dataUri.trim());
  if (!match) {
    throw new BadRequestError(
      'Ảnh không hợp lệ. Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP dạng base64 (không hỗ trợ SVG hoặc URL ngoài).'
    );
  }

  const declaredMime = match[1].toLowerCase();
  const base64Body = match[2].replace(/\s+/g, '');
  const estimatedBytes = Math.floor((base64Body.length * 3) / 4);
  if (estimatedBytes > MAX_DATA_URI_IMAGE_BYTES) {
    throw new BadRequestError('Ảnh đại diện/ảnh bìa inline vượt quá giới hạn 256 KB.');
  }

  const buffer = Buffer.from(base64Body, 'base64');
  const validated = await validateImageBuffer(buffer, MAX_DATA_URI_IMAGE_BYTES);
  if (validated.mime !== declaredMime) {
    throw new BadRequestError('Nội dung ảnh thực tế không khớp với định dạng MIME khai báo.');
  }

  return `data:${validated.mime};base64,${buffer.toString('base64')}`;
}

export async function validateAndExtractAudio(
  filePath: string,
  originalFilename: string
): Promise<ExtractedAudioMetadata> {
  const ext = path.extname(originalFilename).toLowerCase();
  if (!ALLOWED_AUDIO_EXTS.has(ext)) {
    throw new BadRequestError('Định dạng file không được hỗ trợ. Chỉ hỗ trợ MP3, WAV, FLAC, M4A.');
  }

  const stat = await fsPromises.stat(filePath);
  if (stat.size === 0) {
    throw new BadRequestError('File âm thanh rỗng hoặc bị hỏng.');
  }
  const maxBytes = env.MAX_UPLOAD_FILE_SIZE_MB * 1024 * 1024;
  if (stat.size > maxBytes) {
    throw new BadRequestError(
      `File vượt quá dung lượng tối đa ${env.MAX_UPLOAD_FILE_SIZE_MB} MB.`
    );
  }

  const sig = await detectAudioSignature(filePath);
  if (!sig) {
    throw new BadRequestError(
      'Nội dung file không khớp với chữ ký âm thanh hợp lệ (MP3, WAV, FLAC, M4A).'
    );
  }

  // Extract metadata using music-metadata (streams from disk, does not load full file in RAM)
  let parsed;
  try {
    parsed = await parseFile(filePath, { duration: true });
  } catch {
    throw new BadRequestError('Không thể đọc metadata: file âm thanh có thể bị hỏng.');
  }

  // Additional corruption sanity check: container/codec must be recognized
  if (!parsed.format.container && !parsed.format.codec) {
    throw new BadRequestError('File âm thanh bị lỗi cấu trúc hoặc không thể giải mã.');
  }

  const checksum = await computeFileSha256(filePath);

  // Extract embedded artwork safely if present
  let embeddedArtwork: { buffer: Buffer; ext: 'jpg' | 'png' | 'webp' } | null = null;
  const firstPic = parsed.common.picture?.[0];
  if (firstPic?.data && firstPic.data.length > 0) {
    try {
      const buf = Buffer.from(firstPic.data);
      const validImg = await validateImageBuffer(buf);
      embeddedArtwork = { buffer: buf, ext: validImg.ext };
    } catch {
      // Ignore malformed/oversized embedded artwork without rejecting the audio file
      embeddedArtwork = null;
    }
  }

  const title = parsed.common.title?.trim() || fallbackTitleFromFilename(originalFilename);
  const artist = parsed.common.artist?.trim() || 'Unknown Artist';
  const originalAlbumTitle = parsed.common.album?.trim() || null;
  const albumArtist = parsed.common.albumArtist?.trim() || null;
  const duration =
    typeof parsed.format.duration === 'number' && Number.isFinite(parsed.format.duration)
      ? Math.max(0, Math.round(parsed.format.duration))
      : 0;
  const bitrate =
    typeof parsed.format.bitrate === 'number' && Number.isFinite(parsed.format.bitrate)
      ? Math.round(parsed.format.bitrate)
      : null;
  const sampleRate =
    typeof parsed.format.sampleRate === 'number' && Number.isFinite(parsed.format.sampleRate)
      ? Math.round(parsed.format.sampleRate)
      : null;

  return {
    title,
    artist,
    originalAlbumTitle,
    albumArtist,
    duration,
    format: sig.format,
    ext: sig.ext,
    bitrate,
    sampleRate,
    fileSize: stat.size,
    checksum,
    embeddedArtwork,
  };
}
