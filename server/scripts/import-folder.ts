import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { prisma } from '../src/config/prisma.js';
import { getStorage } from '../src/storage/storage.factory.js';
import { uploadService } from '../src/services/upload.service.js';
import { serializeUser } from '../src/utils/serializers.js';
import { parseFile } from 'music-metadata';

const SUPPORTED_EXTS = new Set(['.mp3', '.wav', '.flac', '.m4a']);

async function collectAudioFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectAudioFiles(full)));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTS.has(ext)) {
        files.push(full);
      }
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

async function main() {
  const targetDir = process.argv[2] || path.resolve(process.cwd(), '../db');
  const ownerUsername = process.argv[3] || 'admin';

  console.log(`[import] Scanning "${targetDir}" for audio files...`);
  const audioFiles = await collectAudioFiles(targetDir);
  console.log(`[import] Found ${audioFiles.length} supported audio file(s).`);

  if (audioFiles.length === 0) {
    return;
  }

  const user = await prisma.user.findUnique({ where: { username: ownerUsername } });
  if (!user) {
    throw new Error(`Owner account "${ownerUsername}" not found in PostgreSQL.`);
  }
  const actor = serializeUser(user);

  const storage = getStorage();
  await storage.ensureDirectories();

  // Check if a folder cover image (COVER.jpg / cover.png) exists in targetDir
  let folderCoverBuffer: Buffer | undefined;
  let folderCoverDataUrl: string | null = null;
  for (const candidate of ['COVER.jpg', 'cover.jpg', 'COVER.png', 'cover.png']) {
    const candidatePath = path.join(targetDir, candidate);
    try {
      folderCoverBuffer = await fs.readFile(candidatePath);
      const mime = candidate.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
      folderCoverDataUrl = `data:${mime};base64,${folderCoverBuffer.toString('base64')}`;
      console.log(`[import] Found folder cover: ${candidate} (${folderCoverBuffer.length} bytes)`);
      break;
    } catch {
      // Not present
    }
  }

  // Cache albums by lowercase name for this owner
  const existingAlbums = await prisma.album.findMany({ where: { ownerId: actor.id } });
  const albumByName = new Map(existingAlbums.map((a) => [a.name.trim().toLowerCase(), a.id]));

  let uploaded = 0;
  let duplicates = 0;
  let failed = 0;

  for (const srcPath of audioFiles) {
    const originalname = path.basename(srcPath);
    const tempPath = path.join(storage.getTempDir(), `import-${crypto.randomUUID()}.tmp`);

    try {
      // Peek album tag from metadata so we can group songs cleanly into real albums
      let albumId: string | null = null;
      try {
        const meta = await parseFile(srcPath, { duration: false });
        const albumName = meta.common.album?.trim() || 'Bức Tường Collection';
        if (albumName) {
          const key = albumName.toLowerCase();
          if (albumByName.has(key)) {
            albumId = albumByName.get(key)!;
          } else {
            const createdAlbum = await prisma.album.create({
              data: {
                name: albumName.slice(0, 150),
                description: meta.common.albumArtist
                  ? `Album của ${meta.common.albumArtist}`
                  : `Album nhập từ D:\\Music_player\\db`,
                coverPath: folderCoverDataUrl,
                accentColor: '#ea580c',
                ownerId: actor.id,
              },
            });
            albumByName.set(key, createdAlbum.id);
            albumId = createdAlbum.id;
            console.log(`[import] Created album: "${createdAlbum.name}"`);
          }
        }
      } catch {
        // Fallback to no album if metadata peek fails
      }

      // Copy (never move) so original file in D:\Music_player\db stays intact!
      await fs.copyFile(srcPath, tempPath);

      const song = await uploadService.processSingleUpload(
        actor,
        { path: tempPath, originalname },
        { albumId },
        folderCoverBuffer
      );
      uploaded += 1;
      console.log(
        `[import] ✓ ${song.title} — ${song.artist} (${song.format}, ${song.duration}s${song.hasEmbeddedCover ? ', +cover' : ''})`
      );
    } catch (err: unknown) {
      await storage.deleteTempFile(tempPath);
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('trùng lặp') || msg.includes('SHA-256')) {
        duplicates += 1;
        console.log(`[import] ↷ Skipped duplicate: ${originalname}`);
      } else {
        failed += 1;
        console.error(`[import] ✗ Failed ${originalname}: ${msg}`);
      }
    }
  }

  console.log(
    `\n[import] Summary: uploaded=${uploaded}, duplicates=${duplicates}, failed=${failed}, total=${audioFiles.length}`
  );
}

main()
  .catch((err) => {
    console.error('[import] Fatal error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
