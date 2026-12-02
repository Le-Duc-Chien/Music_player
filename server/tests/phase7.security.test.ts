import path from 'node:path';
import os from 'node:os';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { FilesystemStorage } from '../src/storage/filesystem.storage.js';
import { generateRandomToken, sha256 } from '../src/utils/crypto.js';

const app = createApp();

async function loginAs(username: string, password: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ username, password });
  expect(res.status).toBe(200);
  const cookies = res.headers['set-cookie'] as unknown as string[];
  const csrfCookie = cookies.find((c) => c.startsWith('mymusic_csrf='));
  const csrfToken = csrfCookie ? decodeURIComponent(csrfCookie.split(';')[0].split('=')[1]) : '';
  return { agent, csrfToken, user: res.body.data.user };
}

describe('Phase 7 — Production Security Hardening & Verification', () => {
  let adminSession: Awaited<ReturnType<typeof loginAs>>;
  let memberSession: Awaited<ReturnType<typeof loginAs>>;

  beforeAll(async () => {
    adminSession = await loginAs('admin', 'admin123');
    memberSession = await loginAs('user', 'user123');
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('sets strict security headers and removes X-Powered-By', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.phase).toBe(6);
    expect(res.body.data.checks.database).toBe('ok');
    expect(res.body.data.checks.storage).toBe('ok');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  it('rejects invalid and expired sessions with 401 and purges expired session records', async () => {
    // 1. Forged/invalid session cookie
    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', ['mymusic_session=forged-nonexistent-token-123456']);
    expect(invalidRes.status).toBe(401);

    // 2. Expired session in PostgreSQL
    const rawExpiredToken = generateRandomToken(32);
    const expiredHash = sha256(rawExpiredToken);
    const created = await prisma.session.create({
      data: {
        userId: memberSession.user.id,
        tokenHash: expiredHash,
        csrfToken: generateRandomToken(24),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`mymusic_session=${rawExpiredToken}`]);
    expect(expiredRes.status).toBe(401);

    // Confirm expired session was purged from DB
    const stillExists = await prisma.session.findUnique({ where: { id: created.id } });
    expect(stillExists).toBeNull();
  });

  it('rejects missing or invalid CSRF tokens on state-changing endpoints with 403', async () => {
    const noCsrf = await memberSession.agent
      .post('/api/playlists')
      .send({ name: 'Should Fail No CSRF' });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('FORBIDDEN');

    const wrongCsrf = await memberSession.agent
      .post('/api/playlists')
      .set('X-CSRF-Token', 'deadbeef0000000000000000000000000000000000000000')
      .send({ name: 'Should Fail Bad CSRF' });
    expect(wrongCsrf.status).toBe(403);
  });

  it('rejects disallowed CORS origins cleanly with 403 instead of 500', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil-attacker.example.com');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(res.body)).not.toContain('Error:');
  });

  it('enforces RBAC on Admin API and blocks unauthorized album/song modifications', async () => {
    // Guest -> 401
    const guestAdminRes = await request(app).get('/api/users');
    expect(guestAdminRes.status).toBe(401);

    // Regular member -> 403
    const memberAdminRes = await memberSession.agent.get('/api/users');
    expect(memberAdminRes.status).toBe(403);

    // Member cannot edit/delete an album owned by Admin
    const createdAlbum = await adminSession.agent
      .post('/api/albums')
      .set('X-CSRF-Token', adminSession.csrfToken)
      .send({ name: 'Phase 7 Protected Album' });
    expect(createdAlbum.status).toBe(201);
    const albumId = createdAlbum.body.data.id ?? createdAlbum.body.data.album?.id;
    expect(albumId).toBeTruthy();

    const memberEditAlbum = await memberSession.agent
      .patch(`/api/albums/${albumId}`)
      .set('X-CSRF-Token', memberSession.csrfToken)
      .send({ name: 'Hacked Album' });
    expect(memberEditAlbum.status).toBe(403);

    const memberDeleteAlbum = await memberSession.agent
      .delete(`/api/albums/${albumId}`)
      .set('X-CSRF-Token', memberSession.csrfToken);
    expect(memberDeleteAlbum.status).toBe(403);

    // Cleanup
    await adminSession.agent
      .delete(`/api/albums/${albumId}`)
      .set('X-CSRF-Token', adminSession.csrfToken);
  });

  it('applies dedicated rate-limit headers on login and public share endpoints', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nonexistent_sec_probe', password: 'wrongpassword' });
    expect(loginRes.status).toBe(401);
    expect(loginRes.headers['ratelimit']).toBeDefined();

    const shareRes = await request(app).get('/api/shares/nonexistent-token-probe-123');
    expect(shareRes.status).toBe(404);
    expect(shareRes.headers['ratelimit']).toBeDefined();
  });

  it('blocks path traversal attempts in FilesystemStorage and filters sensitive fields in responses', async () => {
    const storage = new FilesystemStorage(path.join(os.tmpdir(), 'mymusic-sec-test'));
    const maliciousKeys = [
      '../etc/passwd',
      'music/../../.env',
      '..\\..\\Windows\\System32\\drivers\\etc\\hosts',
      'music/valid.mp3\0.jpg',
    ];
    for (const key of maliciousKeys) {
      expect(() => storage.resolveSafePath(key)).toThrow();
    }

    // Confirm sensitive fields are never exposed in /auth/me or /songs
    const meRes = await adminSession.agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    const meJson = JSON.stringify(meRes.body);
    expect(meJson).not.toContain('passwordHash');
    expect(meJson).not.toContain('tokenHash');

    const songsRes = await memberSession.agent.get('/api/songs');
    expect(songsRes.status).toBe(200);
    const songsJson = JSON.stringify(songsRes.body);
    expect(songsJson).not.toContain('storagePath');
    expect(songsJson).not.toContain('passwordHash');
  });
});
