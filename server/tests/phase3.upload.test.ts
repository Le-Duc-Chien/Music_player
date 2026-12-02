import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { UserRole, UserStatus } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/utils/crypto.js';
import { createFilesystemStorage, getStorage, setStorage } from '../src/storage/storage.factory.js';

const app = createApp();

// Valid 1x1 red PNG (67 bytes)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082',
  'hex'
);

// Valid 1x1 blue PNG (for testing manual cover replacement)
const VALID_PNG_BLUE = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d7636060f80f000104010005fe02fe0000000049454e44ae426082',
  'hex'
);

/** Builds a minimal valid PCM WAV buffer (1 second silence @ 8000Hz mono 8-bit) */
function createValidWavBuffer(saltByte = 0x80): Buffer {
  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second
  const buf = Buffer.alloc(44 + numSamples, saltByte);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + numSamples, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28); // byte rate
  buf.writeUInt16LE(1, 32); // block align
  buf.writeUInt16LE(8, 34); // bits per sample
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(numSamples, 40);
  return buf;
}

/** Builds a minimal valid MPEG1 Layer3 128kbps 44.1kHz frame (417 bytes) */
function createMp3Frames(frameCount = 5, fillByte = 0x00): Buffer {
  const frames: Buffer[] = [];
  for (let i = 0; i < frameCount; i += 1) {
    const frame = Buffer.alloc(417, fillByte);
    // Sync 0xFFE + MPEG1(11) + Layer3(01) + NoCRC(1) = 0xFF 0xFB
    // Bitrate 128kbps(1001) + 44.1kHz(00) + padding(0) + private(0) = 0x90
    frame[0] = 0xff;
    frame[1] = 0xfb;
    frame[2] = 0x90;
    frame[3] = 0x00;
    frames.push(frame);
  }
  return Buffer.concat(frames);
}

function encodeSyncSafeInt(val: number): Buffer {
  return Buffer.from([
    (val >> 21) & 0x7f,
    (val >> 14) & 0x7f,
    (val >> 7) & 0x7f,
    val & 0x7f,
  ]);
}

function createId3TextFrame(frameId: string, text: string): Buffer {
  const payload = Buffer.concat([Buffer.from([0x03]), Buffer.from(text, 'utf8')]); // UTF-8
  const header = Buffer.alloc(10);
  header.write(frameId, 0, 'ascii');
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
}

function createId3ApicFrame(pngBuffer: Buffer): Buffer {
  const mime = Buffer.from('image/png\0', 'ascii');
  const picType = Buffer.from([0x03]); // Front cover
  const desc = Buffer.from([0x00]); // empty description
  const payload = Buffer.concat([Buffer.from([0x00]), mime, picType, desc, pngBuffer]);
  const header = Buffer.alloc(10);
  header.write('APIC', 0, 'ascii');
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
}

/** Builds a valid MP3 with ID3v2.3 tags (Title, Artist, Embedded PNG Cover) */
function createTaggedMp3Buffer(title: string, artist: string, includeCover = true): Buffer {
  const frames = [createId3TextFrame('TIT2', title), createId3TextFrame('TPE1', artist)];
  if (includeCover) {
    frames.push(createId3ApicFrame(VALID_PNG_BUFFER));
  }
  const body = Buffer.concat(frames);
  const id3Header = Buffer.concat([
    Buffer.from('ID3', 'ascii'),
    Buffer.from([0x03, 0x00, 0x00]), // v2.3.0
    encodeSyncSafeInt(body.length),
  ]);
  return Buffer.concat([id3Header, body, createMp3Frames(8, 0x11)]);
}

/** Builds a minimal valid FLAC buffer (fLaC + STREAMINFO block) */
function createValidFlacBuffer(): Buffer {
  const magic = Buffer.from('fLaC', 'ascii');
  const blockHeader = Buffer.from([0x80, 0x00, 0x00, 0x22]); // last block, STREAMINFO, len=34
  const streamInfo = Buffer.alloc(34, 0);
  streamInfo.writeUInt16BE(4096, 0); // min block size
  streamInfo.writeUInt16BE(4096, 2); // max block size
  // sampleRate=44100 (20 bits), channels=2 (3 bits -> 1), bps=16 (5 bits -> 15), totalSamples=44100 (36 bits)
  // 44100 = 0x0AC44 -> bytes 10..12
  streamInfo[10] = 0x0a;
  streamInfo[11] = 0xc4;
  streamInfo[12] = 0x42; // 44100 low 4 bits (4) + ch-1(001) + bps-1 high bit(0)
  streamInfo[13] = 0xf0; // bps-1 low 4 bits(1111) + totalSamples high 4 bits(0)
  streamInfo.writeUInt32BE(44100, 14); // 1 second
  return Buffer.concat([magic, blockHeader, streamInfo]);
}

/** Builds a minimal valid M4A buffer (ftyp M4A + moov/mvhd) */
function createValidM4aBuffer(): Buffer {
  const ftyp = Buffer.alloc(24);
  ftyp.writeUInt32BE(24, 0);
  ftyp.write('ftyp', 4, 'ascii');
  ftyp.write('M4A ', 8, 'ascii');
  ftyp.writeUInt32BE(0, 12);
  ftyp.write('M4A ', 16, 'ascii');
  ftyp.write('isom', 20, 'ascii');

  const mvhd = Buffer.alloc(108, 0);
  mvhd.writeUInt32BE(108, 0);
  mvhd.write('mvhd', 4, 'ascii');
  mvhd.writeUInt32BE(1000, 20); // timescale = 1000
  mvhd.writeUInt32BE(2000, 24); // duration = 2 seconds
  mvhd.writeUInt32BE(0x00010000, 28); // rate 1.0
  mvhd.writeUInt16BE(0x0100, 32); // volume 1.0

  const moov = Buffer.alloc(8);
  moov.writeUInt32BE(8 + mvhd.length, 0);
  moov.write('moov', 4, 'ascii');

  return Buffer.concat([ftyp, moov, mvhd]);
}

interface SessionAuth {
  cookie: string[];
  csrfToken: string;
  userId: string;
}

async function loginAs(username: string, password: string): Promise<SessionAuth> {
  const res = await request(app).post('/api/auth/login').send({ username, password });
  expect(res.status).toBe(200);
  const cookies = res.headers['set-cookie'];
  const cookieArr = Array.isArray(cookies) ? cookies : [String(cookies)];
  return {
    cookie: cookieArr,
    csrfToken: res.body.data.csrfToken,
    userId: res.body.data.user.id,
  };
}

describe('Phase 3 — Real Upload, Metadata Extraction, Artwork, Duplicates & Cloud Storage', () => {
  const testPrefix = `p3_${Date.now()}`;
  const adminUsername = `${testPrefix}_admin`;
  const memberAUsername = `${testPrefix}_member_a`;
  const memberBUsername = `${testPrefix}_member_b`;

  let testStorageDir: string;
  const previousStorage = getStorage();

  beforeAll(async () => {
    testStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mymusic-p3-test-'));
    const isolatedStorage = createFilesystemStorage(testStorageDir);
    await isolatedStorage.ensureDirectories();
    setStorage(isolatedStorage);

    const pwdHash = await hashPassword('TestPass123!');
    await Promise.all([
      prisma.user.create({
        data: {
          username: adminUsername,
          email: `${adminUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'P3 Admin',
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
        },
      }),
      prisma.user.create({
        data: {
          username: memberAUsername,
          email: `${memberAUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'P3 Member A',
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        },
      }),
      prisma.user.create({
        data: {
          username: memberBUsername,
          email: `${memberBUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'P3 Member B',
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        },
      }),
    ]);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { username: { startsWith: testPrefix } },
    });
    setStorage(previousStorage);
    await fs.rm(testStorageDir, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it('prevents path traversal in storage layer', () => {
    const storage = getStorage();
    expect(() => storage.resolveSafePath('../secret.txt')).toThrow();
    expect(() => storage.resolveSafePath('music/../../etc/passwd')).toThrow();
    expect(() => storage.resolveSafePath('C:\\Windows\\System32')).toThrow();
  });

  it('rejects unauthenticated upload with 401 and non-admin MEMBER upload with 403', async () => {
    const res = await request(app)
      .post('/api/songs/upload')
      .attach('file', createValidWavBuffer(0x81), 'unauth.wav');
    expect(res.status).toBe(401);

    const memberA = await loginAs(memberAUsername, 'TestPass123!');
    const singleForbidden = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', memberA.cookie)
      .set('X-CSRF-Token', memberA.csrfToken)
      .attach('file', createValidWavBuffer(0x81), 'member_blocked.wav');
    expect(singleForbidden.status).toBe(403);

    const batchForbidden = await request(app)
      .post('/api/songs/upload/batch')
      .set('Cookie', memberA.cookie)
      .set('X-CSRF-Token', memberA.csrfToken)
      .attach('files', createValidWavBuffer(0x81), 'member_batch_blocked.wav');
    expect(batchForbidden.status).toBe(403);
  });

  it('uploads valid MP3 as ADMIN with ID3 metadata & embedded artwork, hides raw storagePath, and serves cover to all members', async () => {
    const admin = await loginAs(adminUsername, 'TestPass123!');
    const memberA = await loginAs(memberAUsername, 'TestPass123!');
    const mp3Buf = createTaggedMp3Buffer('Starlight Symphony', 'Lunar Echo', true);

    const res = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', mp3Buf, 'starlight_raw.mp3');

    expect(res.status).toBe(201);
    const song = res.body.data;
    expect(song.title).toBe('Starlight Symphony');
    expect(song.artist).toBe('Lunar Echo');
    expect(song.format).toBe('MP3');
    expect(song.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(song.storagePath).toBeUndefined(); // Never expose physical path!
    expect(song.hasEmbeddedCover).toBe(true);
    expect(song.hasManualCover).toBe(false);
    expect(song.coverUrl).toBe(`/api/songs/${song.id}/cover`);

    // Verify physical UUID filename exists in storage/music/
    const dbRecord = await prisma.song.findUnique({ where: { id: song.id } });
    expect(dbRecord?.storagePath).toMatch(/^music\/[0-9a-f-]{36}\.mp3$/);
    expect(await getStorage().exists(dbRecord!.storagePath!)).toBe(true);

    // Shared library: Member A can fetch song metadata and cover via authenticated endpoints
    const memberSongRes = await request(app)
      .get(`/api/songs/${song.id}`)
      .set('Cookie', memberA.cookie);
    expect(memberSongRes.status).toBe(200);
    expect(memberSongRes.body.data.title).toBe('Starlight Symphony');

    const coverRes = await request(app)
      .get(`/api/songs/${song.id}/cover`)
      .set('Cookie', memberA.cookie);
    expect(coverRes.status).toBe(200);
    expect(coverRes.headers['content-type']).toContain('image/png');
  });

  it('supports MP3 missing-metadata fallback, WAV, FLAC, M4A, and rejects fake/unsupported/corrupt files', async () => {
    const admin = await loginAs(adminUsername, 'TestPass123!');

    // 1. MP3 without ID3 tags -> title falls back to filename
    const untaggedRes = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', createMp3Frames(6, 0x22), 'My_Acoustic_Sketch.mp3');
    expect(untaggedRes.status).toBe(201);
    expect(untaggedRes.body.data.title).toBe('My Acoustic Sketch');
    expect(untaggedRes.body.data.artist).toBe('Unknown Artist');

    // 2. Valid WAV
    const wavRes = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', createValidWavBuffer(0x82), 'studio_take.wav');
    expect(wavRes.status).toBe(201);
    expect(wavRes.body.data.format).toBe('WAV');
    expect(wavRes.body.data.duration).toBe(1);

    // 3. Valid FLAC
    const flacRes = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', createValidFlacBuffer(), 'lossless_track.flac');
    expect(flacRes.status).toBe(201);
    expect(flacRes.body.data.format).toBe('FLAC');

    // 4. Valid M4A
    const m4aRes = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', createValidM4aBuffer(), 'voice_note.m4a');
    expect(m4aRes.status).toBe(201);
    expect(m4aRes.body.data.format).toBe('M4A');

    // 5. Unsupported extension (.txt)
    const txtRes = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', Buffer.from('hello world'), 'notes.txt');
    expect(txtRes.status).toBe(400);

    // 6. Fake extension (.mp3 containing plain text)
    const fakeRes = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', Buffer.from('NOT AN MP3 FILE AT ALL'), 'spoofed.mp3');
    expect(fakeRes.status).toBe(400);

    // Verify temp directory is cleaned up (no leaked .tmp files)
    const tempEntries = await fs.readdir(getStorage().getTempDir());
    expect(tempEntries.length).toBe(0);
  });

  it('detects SHA-256 duplicates across different filenames', async () => {
    const admin = await loginAs(adminUsername, 'TestPass123!');
    const uniqueWav = createValidWavBuffer(0x95);

    const first = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', uniqueWav, 'original_name.wav');
    expect(first.status).toBe(201);

    // Same admin, different filename -> 409 Conflict
    const dupSameUser = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', uniqueWav, 'renamed_copy.wav');
    expect(dupSameUser.status).toBe(409);
  });

  it('handles multi-file batch upload independently, shared album visibility, artwork override/remove, and safe trash/restore/permanent delete', async () => {
    const memberA = await loginAs(memberAUsername, 'TestPass123!');
    const memberB = await loginAs(memberBUsername, 'TestPass123!');
    const admin = await loginAs(adminUsername, 'TestPass123!');

    // Create album as Admin
    const albRes = await request(app)
      .post('/api/albums')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ name: 'P3 Batch Album' });
    expect(albRes.status).toBe(201);
    const albumId = albRes.body.data.id;

    // Member B cannot upload into any album (403)
    const unauthAlbUpload = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', memberB.cookie)
      .set('X-CSRF-Token', memberB.csrfToken)
      .field('albumId', albumId)
      .attach('file', createValidWavBuffer(0xa1), 'unauth_alb.wav');
    expect(unauthAlbUpload.status).toBe(403);

    // Batch upload as Admin: 1 valid tagged MP3 + 1 fake invalid file -> valid succeeds, invalid fails independently
    const batchRes = await request(app)
      .post('/api/songs/upload/batch')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .field('albumId', albumId)
      .attach('files', createTaggedMp3Buffer('Batch Track One', 'Batch Artist', true), 'batch_ok.mp3')
      .attach('files', Buffer.from('corrupt text'), 'batch_bad.mp3');

    expect(batchRes.status).toBe(201);
    expect(batchRes.body.data.uploadedCount).toBe(1);
    expect(batchRes.body.data.results[0].status).toBe('uploaded');
    expect(batchRes.body.data.results[1].status).toBe('error');

    const songId = batchRes.body.data.results[0].song.id;

    // Shared library: Member A sees the uploaded track via GET /api/albums/:id/songs
    const albSongsRes = await request(app)
      .get(`/api/albums/${albumId}/songs`)
      .set('Cookie', memberA.cookie);
    expect(albSongsRes.status).toBe(200);
    expect(albSongsRes.body.data.some((s: { id: string }) => s.id === songId)).toBe(true);

    // Move song out of album via PATCH /api/songs/:id/album (as Admin)
    const unassignRes = await request(app)
      .patch(`/api/songs/${songId}/album`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ albumId: null });
    expect(unassignRes.status).toBe(200);
    expect(unassignRes.body.data.albumId).toBeNull();

    // Artwork: reject invalid manual cover
    const badCover = await request(app)
      .post(`/api/songs/${songId}/cover`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('cover', Buffer.from('not-an-image'), 'evil.png');
    expect(badCover.status).toBe(400);

    // Artwork: upload valid manual cover -> overrides embedded while preserving embedded
    const goodCover = await request(app)
      .post(`/api/songs/${songId}/cover`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('cover', VALID_PNG_BLUE, 'custom.png');
    expect(goodCover.status).toBe(200);
    expect(goodCover.body.data.hasManualCover).toBe(true);
    expect(goodCover.body.data.hasEmbeddedCover).toBe(true);

    // Remove manual cover -> falls back to embedded artwork
    const removeCover = await request(app)
      .delete(`/api/songs/${songId}/cover`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(removeCover.status).toBe(200);
    expect(removeCover.body.data.hasManualCover).toBe(false);
    expect(removeCover.body.data.hasEmbeddedCover).toBe(true);

    // Safe soft-delete moves physical file music/ -> trash/
    const softDel = await request(app)
      .delete(`/api/songs/${songId}`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(softDel.status).toBe(200);

    const trashedRecord = await prisma.song.findUnique({ where: { id: songId } });
    expect(trashedRecord?.storagePath).toMatch(/^trash\//);
    expect(await getStorage().exists(trashedRecord!.storagePath!)).toBe(true);

    // Admin restores -> moves physical file trash/ -> music/
    const restored = await request(app)
      .post(`/api/songs/${songId}/restore`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(restored.status).toBe(200);

    const restoredRecord = await prisma.song.findUnique({ where: { id: songId } });
    expect(restoredRecord?.storagePath).toMatch(/^music\//);
    expect(await getStorage().exists(restoredRecord!.storagePath!)).toBe(true);

    // Admin permanent delete removes both DB record and physical file
    const storageKeyBeforeDelete = restoredRecord!.storagePath!;
    const permDel = await request(app)
      .delete(`/api/songs/${songId}?permanent=true`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(permDel.status).toBe(200);
    expect(await getStorage().exists(storageKeyBeforeDelete)).toBe(false);
  });
});
