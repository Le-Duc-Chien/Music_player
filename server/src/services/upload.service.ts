import { UserRole } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { getStorage } from '../storage/storage.factory.js';
import { validateAndExtractAudio, validateImageBuffer } from '../utils/fileValidation.js';
import { BadRequestError, ConflictError, ForbiddenError } from '../utils/errors.js';
import { serializeSong, type SafeSongDto } from '../utils/serializers.js';
import type { SafeUser } from '../types/express.js';

export interface UploadMetadataOverride {
  title?: string;
  artist?: string;
  albumId?: string | null;
}

export interface BatchFileResult {
  originalFilename: string;
  status: 'uploaded' | 'duplicate' | 'error';
  song?: SafeSongDto;
  duplicateSongId?: string;
  message?: string;
}

async function validateAlbumOwnership(actor: SafeUser, albumId?: string | null) {
  if (!albumId) return;
  const album = await prisma.album.findUnique({ where: { id: albumId } });
  if (!album) {
    throw new BadRequestError('Album được chọn không tồn tại.');
  }
  if (actor.role !== UserRole.ADMIN && album.ownerId !== actor.id) {
    throw new ForbiddenError('Bạn không có quyền tải bài hát vào album của người khác.');
  }
}

export const uploadService = {
  /**
   * Processes a single temporary audio file on disk:
   * 1. Validates album ownership, file signature, size, and extracts metadata via music-metadata.
   * 2. Computes SHA-256 checksum and checks duplicates (without overwriting or leaking other users' private data).
   * 3. Moves audio to UUID key in storage/music/ and saves embedded/manual covers safely.
   * 4. Commits DB record; compensates (cleans up physical files) if DB creation fails.
   */
  async processSingleUpload(
    actor: SafeUser,
    tempFile: { path: string; originalname: string },
    override: UploadMetadataOverride = {},
    manualCoverBuffer?: Buffer
  ): Promise<SafeSongDto> {
    const storage = getStorage();
    let storedAudioKey: string | null = null;
    let storedEmbeddedCoverKey: string | null = null;
    let storedManualCoverKey: string | null = null;

    try {
      await validateAlbumOwnership(actor, override.albumId);

      // Validate manual cover first if provided
      let validatedManualCover: { buffer: Buffer; ext: 'jpg' | 'png' | 'webp' } | null = null;
      if (manualCoverBuffer && manualCoverBuffer.length > 0) {
        const imgInfo = await validateImageBuffer(manualCoverBuffer);
        validatedManualCover = { buffer: manualCoverBuffer, ext: imgInfo.ext };
      }

      // Validate audio signature & extract metadata
      const extracted = await validateAndExtractAudio(tempFile.path, tempFile.originalname);

      // SHA-256 Duplicate Detection (never uses filename alone)
      const duplicate = await prisma.song.findFirst({
        where: { checksum: extracted.checksum },
      });

      if (duplicate) {
        await storage.deleteTempFile(tempFile.path);
        const isOwnedOrAdmin = actor.role === UserRole.ADMIN || duplicate.ownerId === actor.id;
        throw new ConflictError(
          isOwnedOrAdmin
            ? `File trùng lặp với bài hát đã tồn tại "${duplicate.title}" (${duplicate.isDeleted ? 'đang trong Thùng rác' : 'trong thư viện'}). Không tự ý ghi đè.`
            : 'Nội dung file âm thanh này đã tồn tại trên hệ thống (trùng SHA-256). Không thể tải trùng lặp.'
        );
      }

      // Move audio from temp/ to music/<uuid>.<ext>
      storedAudioKey = await storage.moveTempToBucket(tempFile.path, 'music', extracted.ext);

      // Verify file existence before updating DB references
      const existsOnDisk = await storage.exists(storedAudioKey);
      if (!existsOnDisk) {
        throw new Error('Không thể xác nhận file âm thanh sau khi lưu trữ.');
      }

      // Save embedded artwork if present
      if (extracted.embeddedArtwork) {
        storedEmbeddedCoverKey = await storage.saveBufferToBucket(
          extracted.embeddedArtwork.buffer,
          'covers/embedded',
          extracted.embeddedArtwork.ext
        );
      }

      // Save manual artwork if provided (priority over embedded, without destroying embedded)
      if (validatedManualCover) {
        storedManualCoverKey = await storage.saveBufferToBucket(
          validatedManualCover.buffer,
          'covers/manual',
          validatedManualCover.ext
        );
      }

      // Commit database record
      const created = await prisma.song.create({
        data: {
          title: override.title?.trim() || extracted.title,
          artist: override.artist?.trim() || extracted.artist,
          albumId: override.albumId ?? null,
          ownerId: actor.id,
          duration: extracted.duration,
          format: extracted.format,
          bitrate: extracted.bitrate,
          sampleRate: extracted.sampleRate,
          originalAlbumTitle: extracted.originalAlbumTitle,
          albumArtist: extracted.albumArtist,
          fileName: tempFile.originalname.slice(0, 255),
          fileSize: extracted.fileSize,
          storagePath: storedAudioKey,
          checksum: extracted.checksum,
          embeddedCoverPath: storedEmbeddedCoverKey,
          manualCoverPath: storedManualCoverKey,
        },
      });

      return serializeSong(created);
    } catch (err) {
      // Compensation cleanup for partial failures (filesystem + DB atomicity recovery)
      await storage.deleteTempFile(tempFile.path);
      if (storedAudioKey) {
        await storage.deleteKey(storedAudioKey).catch(() => {});
      }
      if (storedEmbeddedCoverKey) {
        await storage.deleteKey(storedEmbeddedCoverKey).catch(() => {});
      }
      if (storedManualCoverKey) {
        await storage.deleteKey(storedManualCoverKey).catch(() => {});
      }
      throw err;
    }
  },

  /**
   * Processes a batch of uploaded files independently so one invalid/duplicate file
   * never corrupts or blocks the valid files in the same batch.
   */
  async processBatchUpload(
    actor: SafeUser,
    files: Array<{ path: string; originalname: string }>,
    overrides: UploadMetadataOverride[] = []
  ): Promise<BatchFileResult[]> {
    const results: BatchFileResult[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const override = overrides[i] ?? {};

      try {
        const song = await this.processSingleUpload(actor, file, override);
        results.push({
          originalFilename: file.originalname,
          status: 'uploaded',
          song,
        });
      } catch (err) {
        if (err instanceof ConflictError) {
          results.push({
            originalFilename: file.originalname,
            status: 'duplicate',
            message: err.message,
          });
        } else {
          results.push({
            originalFilename: file.originalname,
            status: 'error',
            message: err instanceof Error ? err.message : 'Lỗi không xác định khi xử lý file.',
          });
        }
      }
    }

    return results;
  },
};
