import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { PassThrough, type Readable } from 'node:stream';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { IStorageProvider } from './storage.interface.js';
import { BadRequestError } from '../utils/errors.js';

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
  tempDir?: string;
}

function sanitizeExt(ext: string): string {
  const cleaned = ext.replace(/^\./, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleaned || cleaned.length > 8) {
    throw new BadRequestError('Phần mở rộng file không hợp lệ.');
  }
  return cleaned;
}

function normalizeS3Key(relativeKey: string): string {
  if (!relativeKey || relativeKey.includes('\0')) {
    throw new BadRequestError('Đường dẫn lưu trữ không hợp lệ.');
  }
  const normalized = relativeKey.replace(/\\/g, '/').replace(/^\/+/, '');
  if (
    normalized.startsWith('..') ||
    normalized.includes('/../') ||
    normalized.endsWith('/..') ||
    normalized === '.'
  ) {
    throw new BadRequestError('Phát hiện đường dẫn không an toàn.');
  }
  return normalized;
}

function contentTypeFromExt(ext: string): string {
  switch (ext) {
    case 'mp3':
      return 'audio/mpeg';
    case 'flac':
      return 'audio/flac';
    case 'wav':
      return 'audio/wav';
    case 'm4a':
      return 'audio/mp4';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

export class S3StorageProvider implements IStorageProvider {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly endpoint: string;
  private readonly tempDir: string;

  constructor(config: S3StorageConfig) {
    this.bucket = config.bucket;
    this.endpoint = config.endpoint;
    this.tempDir = path.resolve(config.tempDir || path.join(os.tmpdir(), 'mymusic-temp'));
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle ?? true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  getRootDir(): string {
    return `s3://${this.bucket} (${this.endpoint})`;
  }

  getTempDir(): string {
    return this.tempDir;
  }

  async ensureDirectories(): Promise<void> {
    await fs.mkdir(this.tempDir, { recursive: true });
  }

  async checkHealth(): Promise<boolean> {
    try {
      await fs.access(this.tempDir, fsSync.constants.R_OK | fsSync.constants.W_OK);
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return true;
    } catch {
      return false;
    }
  }

  resolveSafePath(relativeKey: string): string {
    return normalizeS3Key(relativeKey);
  }

  async moveTempToBucket(
    tempFilePath: string,
    bucket: 'music' | 'quarantine',
    ext: string
  ): Promise<string> {
    const cleanExt = sanitizeExt(ext);
    const key = `${bucket}/${crypto.randomUUID()}.${cleanExt}`;
    const stat = await fs.stat(tempFilePath);
    const bodyStream = fsSync.createReadStream(tempFilePath);

    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: bodyStream,
          ContentLength: stat.size,
          ContentType: contentTypeFromExt(cleanExt),
        })
      );
    } finally {
      bodyStream.destroy();
      await fs.unlink(tempFilePath).catch(() => {});
    }

    return key;
  }

  async saveBufferToBucket(
    buffer: Buffer,
    bucket: 'covers/embedded' | 'covers/manual',
    ext: string
  ): Promise<string> {
    const cleanExt = sanitizeExt(ext);
    const key = `${bucket}/${crypto.randomUUID()}.${cleanExt}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentLength: buffer.length,
        ContentType: contentTypeFromExt(cleanExt),
      })
    );
    return key;
  }

  async moveKeyToTrash(relativeKey: string): Promise<string> {
    const sourceKey = normalizeS3Key(relativeKey);
    const destKey = `trash/${crypto.randomUUID()}_${path.posix.basename(sourceKey)}`;

    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: `${this.bucket}/${encodeURIComponent(sourceKey).replace(/%2F/g, '/')}`,
        Key: destKey,
      })
    );
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: sourceKey,
      })
    );
    return destKey;
  }

  async restoreKeyFromTrash(relativeKey: string): Promise<string> {
    const trashKey = normalizeS3Key(relativeKey);
    const base = path.posix.basename(trashKey);
    const ext = path.posix.extname(base).replace(/^\./, '') || 'bin';
    const restoredKey = `music/${crypto.randomUUID()}.${sanitizeExt(ext)}`;

    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: `${this.bucket}/${encodeURIComponent(trashKey).replace(/%2F/g, '/')}`,
        Key: restoredKey,
      })
    );
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: trashKey,
      })
    );
    return restoredKey;
  }

  async deleteKey(relativeKey: string): Promise<boolean> {
    const key = normalizeS3Key(relativeKey);
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  async deleteTempFile(tempFilePath: string): Promise<void> {
    if (!tempFilePath) return;
    await fs.unlink(tempFilePath).catch(() => {});
  }

  async exists(relativeKey: string): Promise<boolean> {
    const key = normalizeS3Key(relativeKey);
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  async getFileStat(relativeKey: string): Promise<{ size: number }> {
    const key = normalizeS3Key(relativeKey);
    const head = await this.client.send(
      new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    return { size: Number(head.ContentLength ?? 0) };
  }

  createReadStream(
    relativeKey: string,
    options?: { start?: number; end?: number }
  ): Readable {
    const key = normalizeS3Key(relativeKey);
    const passThrough = new PassThrough();

    let rangeHeader: string | undefined;
    if (options?.start !== undefined && options?.end !== undefined) {
      rangeHeader = `bytes=${options.start}-${options.end}`;
    } else if (options?.start !== undefined) {
      rangeHeader = `bytes=${options.start}-`;
    }

    let sourceStream: Readable | null = null;
    passThrough.on('close', () => {
      sourceStream?.destroy();
    });

    this.client
      .send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          ...(rangeHeader ? { Range: rangeHeader } : {}),
        })
      )
      .then((response) => {
        if (passThrough.destroyed) {
          (response.Body as Readable | undefined)?.destroy?.();
          return;
        }
        if (!response.Body) {
          passThrough.destroy(new Error('Empty S3 object stream'));
          return;
        }
        sourceStream = response.Body as Readable;
        sourceStream.on('error', (err) => passThrough.destroy(err));
        sourceStream.pipe(passThrough);
      })
      .catch((err) => {
        passThrough.destroy(err instanceof Error ? err : new Error('S3 stream failed'));
      });

    return passThrough;
  }

  async readBuffer(relativeKey: string): Promise<Buffer> {
    const key = normalizeS3Key(relativeKey);
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    if (!response.Body) {
      throw new Error('Empty S3 object body');
    }
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }
}
