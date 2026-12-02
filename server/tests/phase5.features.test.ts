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

function createTestWavBuffer(saltByte = 0x33, durationSec = 2): Buffer {
  const sampleRate = 8000;
  const numSamples = sampleRate * durationSec;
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

describe('Phase 5 — Playlists, Favorites, Listening History & Music Sharing', () => {
  const testPrefix = `p5_${Date.now()}`;
  const adminUsername = `${testPrefix}_admin`;
  const memberAUsername = `${testPrefix}_member_a`;
  const memberBUsername = `${testPrefix}_member_b`;

  let testStorageDir: string;
  const previousStorage = getStorage();

  let song1Id: string;
  let song2Id: string;
  let song3Id: string; // Long song (duration 180s) for threshold testing

  beforeAll(async () => {
    testStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mymusic-p5-test-'));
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
          displayName: 'P5 Admin',
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
        },
      }),
      prisma.user.create({
        data: {
          username: memberAUsername,
          email: `${memberAUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'P5 Member A',
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        },
      }),
      prisma.user.create({
        data: {
          username: memberBUsername,
          email: `${memberBUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'P5 Member B',
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        },
      }),
    ]);

    const admin = await loginAs(adminUsername, 'TestPass123!');

    // Upload 2 real WAV tracks as Admin
    const up1 = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', createTestWavBuffer(0x41, 2), 'p5_track_one.wav');
    expect(up1.status).toBe(201);
    song1Id = up1.body.data.id;

    const up2 = await request(app)
      .post('/api/songs/upload')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('file', createTestWavBuffer(0x42, 2), 'p5_track_two.wav');
    expect(up2.status).toBe(201);
    song2Id = up2.body.data.id;

    // Create a 180-second metadata track for 30s threshold tests
    const s3 = await request(app)
      .post('/api/songs')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ title: 'Long Track 3m', artist: 'P5 Artist', duration: 180, format: 'FLAC' });
    expect(s3.status).toBe(201);
    song3Id = s3.body.data.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { username: { startsWith: testPrefix } },
    });
    setStorage(previousStorage);
    await fs.rm(testStorageDir, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  describe('Playlist Management & Security', () => {
    it('creates, edits, adds/prevents-duplicate/reorders/removes songs, protects privacy, and preserves songs on delete', async () => {
      const memberA = await loginAs(memberAUsername, 'TestPass123!');
      const memberB = await loginAs(memberBUsername, 'TestPass123!');

      // Create playlist with initial song
      const createRes = await request(app)
        .post('/api/playlists')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({
          name: 'Chill Vibes',
          description: 'Evening playlist',
          accentColor: '#8B5CF6',
          songId: song1Id,
        });
      expect(createRes.status).toBe(201);
      const playlistId = createRes.body.data.id;
      expect(createRes.body.data.songIds).toEqual([song1Id]);

      // Reject duplicate song in playlist -> 409
      const dupAdd = await request(app)
        .post(`/api/playlists/${playlistId}/songs`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songId: song1Id });
      expect(dupAdd.status).toBe(409);

      // Reject non-existent song -> 404
      const missingAdd = await request(app)
        .post(`/api/playlists/${playlistId}/songs`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songId: '00000000-0000-4000-8000-000000000000' });
      expect(missingAdd.status).toBe(404);

      // Add song2 and song3
      const add2 = await request(app)
        .post(`/api/playlists/${playlistId}/songs`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songId: song2Id });
      expect(add2.status).toBe(201);

      const add3 = await request(app)
        .post(`/api/playlists/${playlistId}/songs`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songId: song3Id });
      expect(add3.status).toBe(201);
      expect(add3.body.data.songIds).toEqual([song1Id, song2Id, song3Id]);

      // Reorder songs -> [song3, song1, song2]
      const reorderRes = await request(app)
        .patch(`/api/playlists/${playlistId}/reorder`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songIds: [song3Id, song1Id, song2Id] });
      expect(reorderRes.status).toBe(200);
      expect(reorderRes.body.data.songIds).toEqual([song3Id, song1Id, song2Id]);

      // Edit playlist metadata
      const editRes = await request(app)
        .patch(`/api/playlists/${playlistId}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ name: 'Late Night Focus', description: 'Updated desc' });
      expect(editRes.status).toBe(200);
      expect(editRes.body.data.name).toBe('Late Night Focus');

      // Security: Member B cannot view, edit, reorder, or delete Member A's private playlist
      const bGet = await request(app)
        .get(`/api/playlists/${playlistId}`)
        .set('Cookie', memberB.cookie);
      expect(bGet.status).toBe(403);

      const bEdit = await request(app)
        .patch(`/api/playlists/${playlistId}`)
        .set('Cookie', memberB.cookie)
        .set('X-CSRF-Token', memberB.csrfToken)
        .send({ name: 'Hacked' });
      expect(bEdit.status).toBe(403);

      const bDelete = await request(app)
        .delete(`/api/playlists/${playlistId}`)
        .set('Cookie', memberB.cookie)
        .set('X-CSRF-Token', memberB.csrfToken);
      expect(bDelete.status).toBe(403);

      // Remove song1 from playlist
      const remSong = await request(app)
        .delete(`/api/playlists/${playlistId}/songs/${song1Id}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(remSong.status).toBe(200);
      expect(remSong.body.data.songIds).toEqual([song3Id, song2Id]);

      // Delete playlist -> original Song records remain intact
      const delPl = await request(app)
        .delete(`/api/playlists/${playlistId}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(delPl.status).toBe(200);

      const songStillExists = await request(app)
        .get(`/api/songs/${song2Id}`)
        .set('Cookie', memberA.cookie);
      expect(songStillExists.status).toBe(200);
    });
  });

  describe('Favorites Persistence & Isolation', () => {
    it('adds, prevents duplicates, persists across logout/login, isolates per user, and removes favorites', async () => {
      const memberA = await loginAs(memberAUsername, 'TestPass123!');
      const memberB = await loginAs(memberBUsername, 'TestPass123!');

      // Add favorite as Member A
      const addRes = await request(app)
        .post(`/api/favorites/${song1Id}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(addRes.status).toBe(201);

      // Duplicate favorite -> 409
      const dupRes = await request(app)
        .post(`/api/favorites/${song1Id}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(dupRes.status).toBe(409);

      // Member B's favorites are unaffected
      const bFavs = await request(app).get('/api/favorites').set('Cookie', memberB.cookie);
      expect(bFavs.status).toBe(200);
      expect(bFavs.body.data.some((f: { songId: string }) => f.songId === song1Id)).toBe(false);

      // Logout Member A and re-login -> favorite persists in PostgreSQL
      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(logoutRes.status).toBe(200);

      const memberARelogin = await loginAs(memberAUsername, 'TestPass123!');
      const aFavs = await request(app).get('/api/favorites').set('Cookie', memberARelogin.cookie);
      expect(aFavs.status).toBe(200);
      expect(aFavs.body.data.some((f: { songId: string }) => f.songId === song1Id)).toBe(true);

      // Remove favorite
      const delRes = await request(app)
        .delete(`/api/favorites/${song1Id}`)
        .set('Cookie', memberARelogin.cookie)
        .set('X-CSRF-Token', memberARelogin.csrfToken);
      expect(delRes.status).toBe(200);
    });
  });

  describe('Listening History Threshold, Anti-Duplicate & Privacy', () => {
    it('enforces 30s/50% threshold, deduplicates rapid replays, isolates per user, and supports single/clear delete', async () => {
      const memberA = await loginAs(memberAUsername, 'TestPass123!');
      const memberB = await loginAs(memberBUsername, 'TestPass123!');

      // 1. Under threshold for 180s song (10s < 30s) -> NOT recorded
      const tooShort = await request(app)
        .post('/api/history')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songId: song3Id, playedSeconds: 10 });
      expect(tooShort.status).toBe(200);
      expect(tooShort.body.data.recorded).toBe(false);
      expect(tooShort.body.data.reason).toBe('THRESHOLD_NOT_MET');

      // 2. Valid threshold for 180s song (30s >= 30s) -> recorded (201)
      const validLong = await request(app)
        .post('/api/history')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songId: song3Id, playedSeconds: 30 });
      expect(validLong.status).toBe(201);
      expect(validLong.body.data.recorded).toBe(true);
      const entryId = validLong.body.data.entry.id;

      // 3. Rapid duplicate call within cooldown -> NOT duplicated
      const dupRapid = await request(app)
        .post('/api/history')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songId: song3Id, playedSeconds: 35 });
      expect(dupRapid.status).toBe(200);
      expect(dupRapid.body.data.recorded).toBe(false);
      expect(dupRapid.body.data.reason).toBe('DUPLICATE_COOLDOWN');

      // 4. Short track (2s) -> 50% threshold is 1s -> recorded
      const validShort = await request(app)
        .post('/api/history')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ songId: song1Id, playedSeconds: 1 });
      expect(validShort.status).toBe(201);

      // 5. Member B cannot see Member A's history or delete Member A's entry
      const bHist = await request(app).get('/api/history').set('Cookie', memberB.cookie);
      expect(bHist.status).toBe(200);
      expect(bHist.body.data.length).toBe(0);

      const bDel = await request(app)
        .delete(`/api/history/${entryId}`)
        .set('Cookie', memberB.cookie)
        .set('X-CSRF-Token', memberB.csrfToken);
      expect(bDel.status).toBe(403);

      // 6. Member A deletes single entry, then clears all
      const aDelOne = await request(app)
        .delete(`/api/history/${entryId}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(aDelOne.status).toBe(200);

      const aClear = await request(app)
        .delete('/api/history')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(aClear.status).toBe(200);

      const afterClear = await request(app).get('/api/history').set('Cookie', memberA.cookie);
      expect(afterClear.body.data.length).toBe(0);
    });
  });

  describe('Music Sharing — Public Access, Streaming, Toggle, Revoke & Expiry', () => {
    it('shares song and playlist safely, streams 206, blocks IDOR/unauthorized edits, and enforces toggle/revoke/expiry', async () => {
      const memberA = await loginAs(memberAUsername, 'TestPass123!');
      const memberB = await loginAs(memberBUsername, 'TestPass123!');

      // Create playlist as Member A containing song1
      const plRes = await request(app)
        .post('/api/playlists')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ name: 'Shared Roadtrip', songId: song1Id });
      expect(plRes.status).toBe(201);
      const playlistId = plRes.body.data.id;

      // Member B CANNOT create a share link for Member A's private playlist -> 403
      const bSharePl = await request(app)
        .post('/api/shares')
        .set('Cookie', memberB.cookie)
        .set('X-CSRF-Token', memberB.csrfToken)
        .send({ targetType: 'PLAYLIST', playlistId });
      expect(bSharePl.status).toBe(403);

      // Member A creates a Playlist share link
      const sharePlRes = await request(app)
        .post('/api/shares')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ targetType: 'PLAYLIST', playlistId, expiresInHours: 24 });
      expect(sharePlRes.status).toBe(201);
      const { id: shareId, token } = sharePlRes.body.data;

      // Public unauthenticated GET /api/shares/:token succeeds without leaking private fields
      const pubRes = await request(app).get(`/api/shares/${token}`);
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.targetType).toBe('PLAYLIST');
      expect(pubRes.body.data.playlist.name).toBe('Shared Roadtrip');
      expect(pubRes.body.data.playlist.songs.length).toBe(1);
      expect(pubRes.body.data.playlist.songs[0].storagePath).toBeUndefined();
      expect(pubRes.body.data.ownerId).toBeUndefined();

      // Another logged-in account (Member B) can also open the valid share link
      const bOpenShare = await request(app)
        .get(`/api/shares/${token}`)
        .set('Cookie', memberB.cookie);
      expect(bOpenShare.status).toBe(200);

      // Public HTTP Range streaming for song1 inside the shared playlist -> 206
      const pubStream = await request(app)
        .get(`/api/shares/${token}/stream/${song1Id}`)
        .set('Range', 'bytes=0-127');
      expect(pubStream.status).toBe(206);
      expect(pubStream.headers['content-type']).toBe('audio/wav');

      // IDOR protection: cannot stream song2 (NOT in the shared playlist) using this token -> 403
      const idorStream = await request(app).get(`/api/shares/${token}/stream/${song2Id}`);
      expect(idorStream.status).toBe(403);

      // Member B cannot toggle or revoke Member A's share link -> 403
      const bToggle = await request(app)
        .patch(`/api/shares/${shareId}`)
        .set('Cookie', memberB.cookie)
        .set('X-CSRF-Token', memberB.csrfToken)
        .send({ isActive: false });
      expect(bToggle.status).toBe(403);

      // Owner temporarily disables link -> 410 Gone
      const disableRes = await request(app)
        .patch(`/api/shares/${shareId}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ isActive: false });
      expect(disableRes.status).toBe(200);

      const disabledAccess = await request(app).get(`/api/shares/${token}`);
      expect(disabledAccess.status).toBe(410);

      // Owner re-enables link -> 200 OK
      const reEnableRes = await request(app)
        .patch(`/api/shares/${shareId}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ isActive: true });
      expect(reEnableRes.status).toBe(200);
      expect((await request(app).get(`/api/shares/${token}`)).status).toBe(200);

      // Owner revokes link -> 410 Gone for metadata AND streaming
      const revokeRes = await request(app)
        .delete(`/api/shares/${shareId}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(revokeRes.status).toBe(200);

      expect((await request(app).get(`/api/shares/${token}`)).status).toBe(410);
      expect((await request(app).get(`/api/shares/${token}/stream/${song1Id}`)).status).toBe(410);

      // Expired link -> 410 Gone
      const songShareRes = await request(app)
        .post('/api/shares')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ targetType: 'SONG', songId: song1Id });
      expect(songShareRes.status).toBe(201);
      const expiredToken = songShareRes.body.data.token;

      await prisma.shareLink.update({
        where: { id: songShareRes.body.data.id },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });

      const expiredAccess = await request(app).get(`/api/shares/${expiredToken}`);
      expect(expiredAccess.status).toBe(410);
    });
  });
});
