import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { UserRole, UserStatus } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/utils/crypto.js';
import { parseSingleByteRange } from '../src/utils/httpRange.js';
import { createFilesystemStorage, getStorage, setStorage } from '../src/storage/storage.factory.js';

const app = createApp();

function createTestWavBuffer(saltByte = 0x77): Buffer {
  const sampleRate = 8000;
  const numSamples = sampleRate; // 8000 bytes -> total 8044 bytes
  const buf = Buffer.alloc(44 + numSamples, saltByte);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + numSamples, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(numSamples, 40);
  // Put deterministic pattern in data payload so byte range slices can be verified exactly
  for (let i = 0; i < numSamples; i += 1) {
    buf[44 + i] = (i + saltByte) & 0xff;
  }
  return buf;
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

describe('Phase 4 — HTTP Range Audio Streaming & Playback Metrics', () => {
  const testPrefix = `p4_${Date.now()}`;
  const adminUsername = `${testPrefix}_admin`;
  const memberAUsername = `${testPrefix}_member_a`;
  const memberBUsername = `${testPrefix}_member_b`;

  let testStorageDir: string;
  const previousStorage = getStorage();
  const wavBuffer = createTestWavBuffer(0x55);
  let uploadedSongId: string;

  beforeAll(async () => {
    testStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mymusic-p4-test-'));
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
          displayName: 'P4 Admin',
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
        },
      }),
      prisma.user.create({
        data: {
          username: memberAUsername,
          email: `${memberAUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'P4 Member A',
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        },
      }),
      prisma.user.create({
        data: {
          username: memberBUsername,
          email: `${memberBUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'P4 Member B',
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        },
      }),
    ]);

    const admin = await loginAs(adminUsername, 'TestPass123!');
    const uploadRes = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', wavBuffer, 'stream_test.wav');
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.hasAudioFile).toBe(true);
    uploadedSongId = uploadRes.body.data.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { username: { startsWith: testPrefix } },
    });
    setStorage(previousStorage);
    await fs.rm(testStorageDir, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it('unit-tests single byte range parser edge cases', () => {
    expect(parseSingleByteRange('bytes=0-1023', 8044)).toEqual({
      kind: 'valid',
      start: 0,
      end: 1023,
      chunkSize: 1024,
    });
    expect(parseSingleByteRange('bytes=1024-', 8044)).toEqual({
      kind: 'valid',
      start: 1024,
      end: 8043,
      chunkSize: 7020,
    });
    expect(parseSingleByteRange('bytes=-512', 8044)).toEqual({
      kind: 'valid',
      start: 7532,
      end: 8043,
      chunkSize: 512,
    });
    expect(parseSingleByteRange('bytes=9000-', 8044)).toEqual({ kind: 'invalid' });
    expect(parseSingleByteRange('bytes=500-100', 8044)).toEqual({ kind: 'invalid' });
    expect(parseSingleByteRange('bytes=0-10, 20-30', 8044)).toEqual({ kind: 'invalid' });
    expect(parseSingleByteRange('bytes=-0', 8044)).toEqual({ kind: 'invalid' });
    expect(parseSingleByteRange('bytes=0-10', 0)).toEqual({ kind: 'invalid' });
  });

  it('streams full file with 200 OK when no Range header is sent', async () => {
    const memberA = await loginAs(memberAUsername, 'TestPass123!');
    const res = await request(app)
      .get(`/api/songs/${uploadedSongId}/stream`)
      .set('Cookie', memberA.cookie)
      .buffer(true)
      .parse((resStream, cb) => {
        const chunks: Buffer[] = [];
        resStream.on('data', (c: Buffer) => chunks.push(c));
        resStream.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['content-type']).toBe('audio/wav');
    expect(res.headers['content-length']).toBe(String(wavBuffer.length));
    expect(Buffer.compare(res.body, wavBuffer)).toBe(0);
  });

  it('supports bounded, open-ended, and suffix HTTP Range requests (206) and rejects invalid ranges (416)', async () => {
    const memberA = await loginAs(memberAUsername, 'TestPass123!');
    const total = wavBuffer.length;

    const binaryParser = (resStream: NodeJS.ReadableStream, cb: (err: Error | null, data: Buffer) => void) => {
      const chunks: Buffer[] = [];
      resStream.on('data', (c: Buffer) => chunks.push(c));
      resStream.on('end', () => cb(null, Buffer.concat(chunks)));
    };

    // 1. Bounded range: bytes=0-1023
    const r1 = await request(app)
      .get(`/api/songs/${uploadedSongId}/stream`)
      .set('Cookie', memberA.cookie)
      .set('Range', 'bytes=0-1023')
      .buffer(true)
      .parse(binaryParser);
    expect(r1.status).toBe(206);
    expect(r1.headers['content-range']).toBe(`bytes 0-1023/${total}`);
    expect(r1.headers['content-length']).toBe('1024');
    expect(Buffer.compare(r1.body, wavBuffer.subarray(0, 1024))).toBe(0);

    // 2. Open-ended range: bytes=4000-
    const r2 = await request(app)
      .get(`/api/songs/${uploadedSongId}/stream`)
      .set('Cookie', memberA.cookie)
      .set('Range', 'bytes=4000-')
      .buffer(true)
      .parse(binaryParser);
    expect(r2.status).toBe(206);
    expect(r2.headers['content-range']).toBe(`bytes 4000-${total - 1}/${total}`);
    expect(r2.headers['content-length']).toBe(String(total - 4000));
    expect(Buffer.compare(r2.body, wavBuffer.subarray(4000))).toBe(0);

    // 3. Suffix range: bytes=-512
    const r3 = await request(app)
      .get(`/api/songs/${uploadedSongId}/stream`)
      .set('Cookie', memberA.cookie)
      .set('Range', 'bytes=-512')
      .buffer(true)
      .parse(binaryParser);
    expect(r3.status).toBe(206);
    expect(r3.headers['content-range']).toBe(`bytes ${total - 512}-${total - 1}/${total}`);
    expect(r3.headers['content-length']).toBe('512');
    expect(Buffer.compare(r3.body, wavBuffer.subarray(total - 512))).toBe(0);

    // 4. Out-of-bounds range -> 416
    const r4 = await request(app)
      .get(`/api/songs/${uploadedSongId}/stream`)
      .set('Cookie', memberA.cookie)
      .set('Range', 'bytes=999999-');
    expect(r4.status).toBe(416);
    expect(r4.headers['content-range']).toBe(`bytes */${total}`);
  });

  it('enforces auth (401), shared library streaming for all members (206), missing/deleted song (404), and playCount update', async () => {
    const memberA = await loginAs(memberAUsername, 'TestPass123!');
    const memberB = await loginAs(memberBUsername, 'TestPass123!');
    const admin = await loginAs(adminUsername, 'TestPass123!');

    // Unauthenticated -> 401
    const unauth = await request(app).get(`/api/songs/${uploadedSongId}/stream`);
    expect(unauth.status).toBe(401);

    // Shared library: Member B CAN stream Admin's song -> 206
    const memberBStream = await request(app)
      .get(`/api/songs/${uploadedSongId}/stream`)
      .set('Cookie', memberB.cookie)
      .set('Range', 'bytes=0-63');
    expect(memberBStream.status).toBe(206);

    // Admin can stream song -> 206
    const adminStream = await request(app)
      .get(`/api/songs/${uploadedSongId}/stream`)
      .set('Cookie', admin.cookie)
      .set('Range', 'bytes=0-63');
    expect(adminStream.status).toBe(206);

    // Missing song UUID -> 404
    const missing = await request(app)
      .get('/api/songs/00000000-0000-4000-8000-000000000000/stream')
      .set('Cookie', memberA.cookie);
    expect(missing.status).toBe(404);

    // Record play increments playCount for any authenticated member
    const playRes = await request(app)
      .post(`/api/songs/${uploadedSongId}/play`)
      .set('Cookie', memberB.cookie)
      .set('X-CSRF-Token', memberB.csrfToken);
    expect(playRes.status).toBe(200);
    expect(playRes.body.data.playCount).toBe(1);
    expect(playRes.body.data.lastPlayedAt).toBeTruthy();

    // Member A cannot delete Admin's song -> 403
    const memberSoftDel = await request(app)
      .delete(`/api/songs/${uploadedSongId}`)
      .set('Cookie', memberA.cookie)
      .set('X-CSRF-Token', memberA.csrfToken);
    expect(memberSoftDel.status).toBe(403);

    // Admin soft-deletes song -> cannot be streamed (404)
    const softDel = await request(app)
      .delete(`/api/songs/${uploadedSongId}`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(softDel.status).toBe(200);

    const streamDeleted = await request(app)
      .get(`/api/songs/${uploadedSongId}/stream`)
      .set('Cookie', memberA.cookie);
    expect(streamDeleted.status).toBe(404);
  });
});
