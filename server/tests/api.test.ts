import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { UserRole, UserStatus } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateRandomToken, hashPassword, sha256 } from '../src/utils/crypto.js';

const app = createApp();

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

describe('My Music Phase 2 API — Auth, RBAC, Albums & Songs', () => {
  const testPrefix = `test_${Date.now()}`;
  const adminUsername = `${testPrefix}_admin`;
  const memberAUsername = `${testPrefix}_member_a`;
  const memberBUsername = `${testPrefix}_member_b`;

  let adminId: string;
  let memberAId: string;
  let memberBId: string;

  beforeAll(async () => {
    const pwdHash = await hashPassword('TestPass123!');

    const [admin, memberA, memberB] = await Promise.all([
      prisma.user.create({
        data: {
          username: adminUsername,
          email: `${adminUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'Test Admin',
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
        },
      }),
      prisma.user.create({
        data: {
          username: memberAUsername,
          email: `${memberAUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'Member A',
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        },
      }),
      prisma.user.create({
        data: {
          username: memberBUsername,
          email: `${memberBUsername}@test.local`,
          passwordHash: pwdHash,
          displayName: 'Member B',
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        },
      }),
    ]);

    adminId = admin.id;
    memberAId = memberA.id;
    memberBId = memberB.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: {
        username: { startsWith: testPrefix },
      },
    });
    await prisma.$disconnect();
  });

  describe('Authentication & Session Security', () => {
    it('rejects missing credentials with 400', async () => {
      const res = await request(app).post('/api/auth/login').send({ username: '' });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('rejects unknown account with 401', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'nonexistent_user_xyz', password: 'TestPass123!' });
      expect(res.status).toBe(401);
    });

    it('rejects invalid password with 401', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: memberAUsername, password: 'WrongPassword!' });
      expect(res.status).toBe(401);
    });

    it('logs in with valid credentials, sets HttpOnly cookie, hides passwordHash, and supports /me + logout', async () => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ username: memberAUsername, password: 'TestPass123!' });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.success).toBe(true);
      expect(loginRes.body.data.user.username).toBe(memberAUsername);
      expect(loginRes.body.data.user.passwordHash).toBeUndefined();
      expect(loginRes.body.data.csrfToken).toBeTruthy();

      const setCookie = loginRes.headers['set-cookie'];
      const cookieArr = Array.isArray(setCookie) ? setCookie : [String(setCookie)];
      const sessionCookie = cookieArr.find((c) => c.startsWith('mymusic_session='));
      expect(sessionCookie).toBeTruthy();
      expect(sessionCookie).toContain('HttpOnly');

      // /api/auth/me works with cookie
      const meRes = await request(app).get('/api/auth/me').set('Cookie', cookieArr);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.id).toBe(memberAId);

      // Logout fails without CSRF token
      const badLogout = await request(app).post('/api/auth/logout').set('Cookie', cookieArr);
      expect(badLogout.status).toBe(403);

      // Logout succeeds with CSRF token
      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', cookieArr)
        .set('X-CSRF-Token', loginRes.body.data.csrfToken);
      expect(logoutRes.status).toBe(200);

      // Session is invalidated after logout
      const afterLogout = await request(app).get('/api/auth/me').set('Cookie', cookieArr);
      expect(afterLogout.status).toBe(401);
    });

    it('rejects unauthenticated access to protected routes', async () => {
      const res = await request(app).get('/api/albums');
      expect(res.status).toBe(401);
    });

    it('rejects expired session with 401 and cleans it up', async () => {
      const rawToken = generateRandomToken(32);
      const tokenHash = sha256(rawToken);
      const expiredSession = await prisma.session.create({
        data: {
          userId: memberAId,
          tokenHash,
          csrfToken: generateRandomToken(24),
          expiresAt: new Date(Date.now() - 60_000),
        },
      });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', [`mymusic_session=${rawToken}`]);

      expect(res.status).toBe(401);
      const stillExists = await prisma.session.findUnique({ where: { id: expiredSession.id } });
      expect(stillExists).toBeNull();
    });
  });

  describe('Authorization (RBAC) & User Management', () => {
    it('prevents MEMBER from accessing admin user endpoints or changing roles', async () => {
      const memberA = await loginAs(memberAUsername, 'TestPass123!');

      const listRes = await request(app).get('/api/users').set('Cookie', memberA.cookie);
      expect(listRes.status).toBe(403);

      const roleRes = await request(app)
        .patch(`/api/users/${memberBId}/role`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ role: 'ADMIN' });
      expect(roleRes.status).toBe(403);
    });

    it('allows ADMIN to list users, provision user, change role/status, and invalidates disabled sessions', async () => {
      const admin = await loginAs(adminUsername, 'TestPass123!');
      const memberB = await loginAs(memberBUsername, 'TestPass123!');

      // List users
      const listRes = await request(app).get('/api/users').set('Cookie', admin.cookie);
      expect(listRes.status).toBe(200);
      expect(Array.isArray(listRes.body.data)).toBe(true);

      // Provision a new member
      const newUsername = `${testPrefix}_invited`;
      const createRes = await request(app)
        .post('/api/users')
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          username: newUsername,
          email: `${newUsername}@test.local`,
          password: 'InvitedPass123!',
          displayName: 'Invited Member',
          role: 'MEMBER',
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.data.passwordHash).toBeUndefined();

      // Disable Member B -> immediately invalidates Member B's active session
      const disableRes = await request(app)
        .patch(`/api/users/${memberBId}/status`)
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ status: 'DISABLED' });
      expect(disableRes.status).toBe(200);

      const memberBCheck = await request(app).get('/api/auth/me').set('Cookie', memberB.cookie);
      expect(memberBCheck.status).toBe(401);

      // Re-enable Member B for subsequent tests
      const enableRes = await request(app)
        .patch(`/api/users/${memberBId}/status`)
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ status: 'ACTIVE' });
      expect(enableRes.status).toBe(200);
    });
  });

  describe('Albums & Shared Library Ownership Validation', () => {
    it('allows shared read, enforces edit/delete ownership, restricts song creation to Admin, and preserves songs on album delete (Business Rule #8)', async () => {
      const admin = await loginAs(adminUsername, 'TestPass123!');
      const memberA = await loginAs(memberAUsername, 'TestPass123!');
      const memberB = await loginAs(memberBUsername, 'TestPass123!');

      // Invalid input
      const invalidRes = await request(app)
        .post('/api/albums')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ name: '' });
      expect(invalidRes.status).toBe(400);

      // Create album as Member A
      const createRes = await request(app)
        .post('/api/albums')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ name: 'Member A Album', description: 'Chill tracks' });
      expect(createRes.status).toBe(201);
      const albumId = createRes.body.data.id;

      // Shared library: Member B CAN view Member A's album (200), but CANNOT update or delete it (403)
      const bGet = await request(app).get(`/api/albums/${albumId}`).set('Cookie', memberB.cookie);
      expect(bGet.status).toBe(200);

      const bPatch = await request(app)
        .patch(`/api/albums/${albumId}`)
        .set('Cookie', memberB.cookie)
        .set('X-CSRF-Token', memberB.csrfToken)
        .send({ name: 'Hacked' });
      expect(bPatch.status).toBe(403);

      // Member A CANNOT create/upload songs (Admin-only)
      const memberSongRes = await request(app)
        .post('/api/songs')
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ title: 'Blocked Song', artist: 'Artist A', albumId, format: 'FLAC', duration: 210 });
      expect(memberSongRes.status).toBe(403);

      // Admin adds a song into the album
      const songRes = await request(app)
        .post('/api/songs')
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ title: 'Preserved Song', artist: 'Artist A', albumId, format: 'FLAC', duration: 210 });
      expect(songRes.status).toBe(201);
      const songId = songRes.body.data.id;

      // Member A updates album
      const updateRes = await request(app)
        .patch(`/api/albums/${albumId}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken)
        .send({ name: 'Member A Album Updated' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.name).toBe('Member A Album Updated');

      // Member A deletes album -> song MUST remain with albumId = null and remain visible in shared library
      const delRes = await request(app)
        .delete(`/api/albums/${albumId}`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(delRes.status).toBe(200);

      const songCheck = await request(app)
        .get(`/api/songs/${songId}`)
        .set('Cookie', memberA.cookie);
      expect(songCheck.status).toBe(200);
      expect(songCheck.body.data.albumId).toBeNull();
    });
  });

  describe('Songs Metadata, Shared Library & Admin-Only Upload', () => {
    it('restricts creation to Admin, allows shared read for all members, enforces edit/delete ownership, and supports soft/permanent delete', async () => {
      const memberA = await loginAs(memberAUsername, 'TestPass123!');
      const memberB = await loginAs(memberBUsername, 'TestPass123!');
      const admin = await loginAs(adminUsername, 'TestPass123!');

      // Non-existent album reference -> 400 (as Admin)
      const badAlbumRes = await request(app)
        .post('/api/songs')
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          title: 'Bad Ref Song',
          albumId: '00000000-0000-4000-8000-000000000000',
        });
      expect(badAlbumRes.status).toBe(400);

      // Create song metadata as Admin
      const createRes = await request(app)
        .post('/api/songs')
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ title: 'Midnight Test', artist: 'Tester', duration: 180, format: 'MP3' });
      expect(createRes.status).toBe(201);
      const songId = createRes.body.data.id;

      // Both Member A and Member B can see the song in the shared library
      const aGet = await request(app).get(`/api/songs/${songId}`).set('Cookie', memberA.cookie);
      expect(aGet.status).toBe(200);
      const bGet = await request(app).get(`/api/songs/${songId}`).set('Cookie', memberB.cookie);
      expect(bGet.status).toBe(200);

      // Member B cannot modify Admin's song
      const bUpdate = await request(app)
        .patch(`/api/songs/${songId}`)
        .set('Cookie', memberB.cookie)
        .set('X-CSRF-Token', memberB.csrfToken)
        .send({ title: 'Unauthorized Edit' });
      expect(bUpdate.status).toBe(403);

      // Member A cannot delete Admin's song
      const aPermDel = await request(app)
        .delete(`/api/songs/${songId}?permanent=true`)
        .set('Cookie', memberA.cookie)
        .set('X-CSRF-Token', memberA.csrfToken);
      expect(aPermDel.status).toBe(403);

      // Admin soft-deletes (hides) song
      const adminSoftDel = await request(app)
        .delete(`/api/songs/${songId}`)
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(adminSoftDel.status).toBe(200);
      expect(adminSoftDel.body.data.permanent).toBe(false);

      // Admin sees hidden song and can restore it
      const adminRestore = await request(app)
        .post(`/api/songs/${songId}/restore`)
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(adminRestore.status).toBe(200);
      expect(adminRestore.body.data.isDeleted).toBe(false);

      // Admin permanently deletes song
      const adminPermDel = await request(app)
        .delete(`/api/songs/${songId}?permanent=true`)
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(adminPermDel.status).toBe(200);
      expect(adminPermDel.body.data.permanent).toBe(true);

      const gone = await prisma.song.findUnique({ where: { id: songId } });
      expect(gone).toBeNull();
      expect(adminId).toBeTruthy();
    });
  });
});
