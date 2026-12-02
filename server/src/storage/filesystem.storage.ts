import fsSync, { type ReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { IStorageProvider, StorageBucket } from './storage.interface.js';
import { BadRequestError } from '../utils/errors.js';

const ALL_BUCKETS: StorageBucket[] = [
  'music',
  'covers/embedded',
  'covers/manual',
  'temp',
  'quarantine',
  'trash',
];

function sanitizeExt(ext: string): string {
  const cleaned = ext.replace(/^\./, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleaned || cleaned.length > 8) {
    throw new BadRequestError('Phần mở rộng file không hợp lệ.');
  }
  return cleaned;
}

async function moveFileSafe(src: string, dest: string): Promise<void> {
  try {
    // Ensure destination does not already exist (no accidental overwrite)
    await fs.access(dest);
    throw new Error(`Destination file already exists: ${path.basename(dest)}`);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') throw err;
  }

  try {
    await fs.rename(src, dest);
  } catch (err: unknown) {
    // Fallback for cross-device moves (e.g., /tmp -> mounted Cloud Block Volume)
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EXDEV') {
      await fs.copyFile(src, dest, fs.constants.COPYFILE_EXCL);
      await fs.unlink(src).catch(() => {});
      return;
    }
    throw err;
  }
}

export class FilesystemStorage implements IStorageProvider {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  getRootDir(): string {
    return this.rootDir;
  }

  getTempDir(): string {
    return path.join(this.rootDir, 'temp');
  }

  async ensureDirectories(): Promise<void> {
    await fs.mkdir(this.rootDir, { recursive: true });
    for (const bucket of ALL_BUCKETS) {
      await fs.mkdir(path.join(this.rootDir, bucket), { recursive: true });
    }
  }

  async checkHealth(): Promise<boolean> {
    try {
      await fs.access(this.rootDir, fsSync.constants.R_OK | fsSync.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  resolveSafePath(relativeKey: string): string {
    if (!relativeKey || relativeKey.includes('\0')) {
      throw new BadRequestError('Đường dẫn lưu trữ không hợp lệ.');
    }

    // Normalize slashes and reject absolute paths or traversal attempts
    const normalized = relativeKey.replace(/\\/g, '/').replace(/^\/+/, '');
    if (
      normalized.startsWith('..') ||
      normalized.includes('/../') ||
      normalized.endsWith('/..') ||
      /^[a-zA-Z]:/.test(normalized)
    ) {
      throw new BadRequestError('Phát hiện đường dẫn không an toàn (path traversal).');
    }

    const fullPath = path.resolve(this.rootDir, normalized);
    const rootWithSep = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;

    if (!fullPath.startsWith(rootWithSep)) {
      throw new BadRequestError('Đường dẫn vượt ngoài phạm vi thư mục lưu trữ.');
    }

    return fullPath;
  }

  async moveTempToBucket(
    tempFilePath: string,
    bucket: 'music' | 'quarantine',
    ext: string
  ): Promise<string> {
    await this.ensureDirectories();
    const safeExt = sanitizeExt(ext);
    const key = `${bucket}/${crypto.randomUUID()}.${safeExt}`;
    const destPath = this.resolveSafePath(key);
    await moveFileSafe(tempFilePath, destPath);
    return key;
  }

  async saveBufferToBucket(
    buffer: Buffer,
    bucket: 'covers/embedded' | 'covers/manual',
    ext: string
  ): Promise<string> {
    await this.ensureDirectories();
    const safeExt = sanitizeExt(ext);
    const key = `${bucket}/${crypto.randomUUID()}.${safeExt}`;
    const destPath = this.resolveSafePath(key);
    await fs.writeFile(destPath, buffer, { flag: 'wx' });
    return key;
  }

  async moveKeyToTrash(relativeKey: string): Promise<string> {
    await this.ensureDirectories();
    if (relativeKey.startsWith('trash/')) return relativeKey;
    const srcPath = this.resolveSafePath(relativeKey);
    const baseName = path.basename(srcPath);
    const trashKey = `trash/${baseName}`;
    const destPath = this.resolveSafePath(trashKey);

    try {
      await fs.access(srcPath);
    } catch {
      return relativeKey;
    }

    await moveFileSafe(srcPath, destPath);
    return trashKey;
  }

  async restoreKeyFromTrash(relativeKey: string): Promise<string> {
    await this.ensureDirectories();
    if (!relativeKey.startsWith('trash/')) return relativeKey;
    const srcPath = this.resolveSafePath(relativeKey);
    const baseName = path.basename(srcPath);
    const musicKey = `music/${baseName}`;
    const destPath = this.resolveSafePath(musicKey);

    try {
      await fs.access(srcPath);
    } catch {
      return relativeKey;
    }

    await moveFileSafe(srcPath, destPath);
    return musicKey;
  }

  async deleteKey(relativeKey: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(relativeKey);
    try {
      await fs.unlink(fullPath);
      return true;
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') return false;
      throw err;
    }
  }

  async deleteTempFile(tempFilePath: string): Promise<void> {
    try {
      await fs.unlink(tempFilePath);
    } catch {
      // Ignore already-deleted temp files
    }
  }

  async exists(relativeKey: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(relativeKey);
    try {
      await fs.access(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  async getFileStat(relativeKey: string): Promise<{ size: number }> {
    const fullPath = this.resolveSafePath(relativeKey);
    const stat = await fs.stat(fullPath);
    return { size: stat.size };
  }

  createReadStream(
    relativeKey: string,
    options?: { start?: number; end?: number }
  ): ReadStream {
    const fullPath = this.resolveSafePath(relativeKey);
    return fsSync.createReadStream(fullPath, {
      ...(options?.start !== undefined ? { start: options.start } : {}),
      ...(options?.end !== undefined ? { end: options.end } : {}),
      highWaterMark: 64 * 1024, // 64KB chunks — low memory footprint
    });
  }

  async readBuffer(relativeKey: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(relativeKey);
    return fs.readFile(fullPath);
  }
}
