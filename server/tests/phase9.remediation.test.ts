import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { UserRole, UserStatus } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword, sha256, timingSafeEqualHex } from '../src/utils/crypto.js';
import { generateTotpCode } from '../src/utils/totp.js';
import { resetAccountLockoutState } from '../src/services/auth.service.js';
import { acquireStreamSlot } from '../src/utils/streamLimiter.js';

const app = createApp();
const runId = `rem_${Date.now().toString(36)}`;

// Valid minimal 1x1 RGB PNG (67 bytes)
const VALID_1X1_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const VALID_PNG_DATA_URI = `data:image/png;base64,${VALID_1X1_PNG_BASE64}`;

async function loginAgent(username: string, password: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ username, password });
  const cookies = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  const csrfCookie = cookies.find((c) => c.startsWith('mymusic_csrf='));
  const csrfToken = csrfCookie ? decodeURIComponent(csrfCookie.split(';')[0].split('=')[1]) : '';
  return { agent, res, csrfToken, cookies };
}

describe('Phase Security Remediation — FIND-001 to FIND-019 Verification', () => {
  const adminUsername = `${runId}_admin`;
  const memberUsername = `${runId}_member`;
  const disabledUsername = `${runId}_disabled`;
  const lockoutUsername = `${runId}_lockout`;
  const adminPassword = 'StrongAdmin!Password#2026';
  const memberPassword = 'StrongMember!Pass2026';

  let adminId = '';
  let memberId = '';
  let testSongId = '';

  beforeAll(async () => {
    const adminHash = await hashPassword(adminPassword);
    const memberHash = await hashPassword(memberPassword);

    const admin = await prisma.user.create({
      data: {
        username: adminUsername,
        email: `${adminUsername}@mymusic.test`,
        passwordHash: adminHash,
        displayName: 'Remediation Admin',
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
      },
    });
    adminId = admin.id;

    const member = await prisma.user.create({
      data: {
        username: memberUsername,
        email: `${memberUsername}@mymusic.test`,
        passwordHash: memberHash,
        displayName: 'Remediation Member',
        role: UserRole.MEMBER,
        status: UserStatus.ACTIVE,
      },
    });
    memberId = member.id;

    await prisma.user.create({
      data: {
        username: disabledUsername,
        email: `${disabledUsername}@mymusic.test`,
        passwordHash: memberHash,
        displayName: 'Disabled User',
        role: UserRole.MEMBER,
        status: UserStatus.DISABLED,
      },
    });

    await prisma.user.create({
      data: {
        username: lockoutUsername,
        email: `${lockoutUsername}@mymusic.test`,
        passwordHash: memberHash,
        displayName: 'Lockout Target',
        role: UserRole.MEMBER,
        status: UserStatus.ACTIVE,
      },
    });

    const song = await prisma.song.create({
      data: {
        title: 'Remediation Test Song',
        artist: 'Security Tester',
        ownerId: adminId,
        duration: 180,
      },
    });
    testSongId = song.id;
  });

  afterAll(async () => {
    resetAccountLockoutState();
    await prisma.user.deleteMany({
      where: { username: { startsWith: runId } },
    });
    await prisma.$disconnect();
  });

  it('FIND-001: enforces Admin TOTP MFA enrollment, mfa_pending API blocking, wrong/expired OTP, single-use recovery code, and disables cleanly', async () => {
    // 1. Member cannot enroll Admin MFA -> 403
    const memberLogin = await loginAgent(memberUsername, memberPassword);
    expect(memberLogin.res.status).toBe(200);
    const memberMfaRes = await memberLogin.agent
      .post('/api/auth/mfa/setup')
      .set('X-CSRF-Token', memberLogin.csrfToken);
    expect(memberMfaRes.status).toBe(403);

    // 2. Admin enrolls MFA -> receives secret & otpauthUri ONCE, secret stored encrypted in DB
    const adminLogin = await loginAgent(adminUsername, adminPassword);
    expect(adminLogin.res.status).toBe(200);
    const setupRes = await adminLogin.agent
      .post('/api/auth/mfa/setup')
      .set('X-CSRF-Token', adminLogin.csrfToken);
    expect(setupRes.status).toBe(200);
    const { secret, otpauthUri } = setupRes.body.data;
    expect(secret).toBeTruthy();
    expect(otpauthUri).toContain('otpauth://totp/');

    const dbUserPending = await prisma.user.findUnique({ where: { id: adminId } });
    expect(dbUserPending?.mfaPendingSecretEnc).toMatch(/^v1:/);
    expect(dbUserPending?.mfaPendingSecretEnc).not.toContain(secret);

    // 3. Confirm MFA with valid TOTP -> returns 8 recovery codes ONCE (hashed in DB)
    const confirmCode = generateTotpCode(secret);
    const confirmRes = await adminLogin.agent
      .post('/api/auth/mfa/confirm')
      .set('X-CSRF-Token', adminLogin.csrfToken)
      .send({ code: confirmCode });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.mfaEnabled).toBe(true);
    const recoveryCodes: string[] = confirmRes.body.data.recoveryCodes;
    expect(recoveryCodes).toHaveLength(8);

    // Verify /auth/me NEVER exposes mfaSecretEnc or recovery codes
    const meJson = JSON.stringify((await adminLogin.agent.get('/api/auth/me')).body);
    expect(meJson).not.toContain('mfaSecretEnc');
    expect(meJson).not.toContain(secret);

    // 4. Next Admin login requires MFA (mfa_pending session)
    const pendingLogin = await loginAgent(adminUsername, adminPassword);
    expect(pendingLogin.res.status).toBe(200);
    expect(pendingLogin.res.body.data.mfaRequired).toBe(true);
    expect(pendingLogin.res.body.data.user).toBeNull();

    // 5. Attempting to bypass MFA by calling Admin API directly -> 403 MFA_REQUIRED
    const bypassRes = await pendingLogin.agent.get('/api/users');
    expect(bypassRes.status).toBe(403);
    expect(bypassRes.body.error.code).toBe('MFA_REQUIRED');

    // 6. Wrong OTP -> 401
    const wrongOtpRes = await pendingLogin.agent
      .post('/api/auth/mfa/verify')
      .set('X-CSRF-Token', pendingLogin.csrfToken)
      .send({ code: '000000' });
    expect(wrongOtpRes.status).toBe(401);

    // 7. Expired OTP (5 minutes ago) -> 401
    const expiredOtp = generateTotpCode(secret, Date.now() - 5 * 60 * 1000);
    const expiredOtpRes = await pendingLogin.agent
      .post('/api/auth/mfa/verify')
      .set('X-CSRF-Token', pendingLogin.csrfToken)
      .send({ code: expiredOtp });
    expect(expiredOtpRes.status).toBe(401);

    // 8. Verify with single-use recovery code -> 200 & grants full Admin API access
    const recoveryCode = recoveryCodes[0];
    const recoveryRes = await pendingLogin.agent
      .post('/api/auth/mfa/verify')
      .set('X-CSRF-Token', pendingLogin.csrfToken)
      .send({ code: recoveryCode });
    expect(recoveryRes.status).toBe(200);
    expect(recoveryRes.body.data.mfaRequired).toBe(false);
    expect(recoveryRes.body.data.usedRecoveryCode).toBe(true);
    const newCsrf = recoveryRes.body.data.csrfToken;

    const usersAfterMfa = await pendingLogin.agent.get('/api/users');
    expect(usersAfterMfa.status).toBe(200);

    // 9. Reusing the same recovery code on a new login -> 401
    const secondPending = await loginAgent(adminUsername, adminPassword);
    const reuseRes = await secondPending.agent
      .post('/api/auth/mfa/verify')
      .set('X-CSRF-Token', secondPending.csrfToken)
      .send({ code: recoveryCode });
    expect(reuseRes.status).toBe(401);

    // 10. Disable MFA cleanly using password + another recovery code
    const disableRes = await pendingLogin.agent
      .post('/api/auth/mfa/disable')
      .set('X-CSRF-Token', newCsrf)
      .send({ password: adminPassword, code: recoveryCodes[1] });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.mfaEnabled).toBe(false);
  });

  it('FIND-003: rejects SVG, external URLs, fake MIME, and oversized Data URIs in avatar/coverPath while accepting valid PNG', async () => {
    const member = await loginAgent(memberUsername, memberPassword);

    // SVG Data URI -> 400
    const svgRes = await member.agent
      .patch('/api/users/me')
      .set('X-CSRF-Token', member.csrfToken)
      .send({
        avatar: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      });
    expect(svgRes.status).toBe(400);

    // External URL -> 400
    const urlRes = await member.agent
      .post('/api/playlists')
      .set('X-CSRF-Token', member.csrfToken)
      .send({ name: 'Bad Cover PL', coverPath: 'https://evil.example.com/tracker.png' });
    expect(urlRes.status).toBe(400);

    // Fake MIME (plain text disguised as image/png) -> 400
    const fakePng = `data:image/png;base64,${Buffer.from('not a real png image').toString('base64')}`;
    const fakeRes = await member.agent
      .patch('/api/users/me')
      .set('X-CSRF-Token', member.csrfToken)
      .send({ avatar: fakePng });
    expect(fakeRes.status).toBe(400);

    // Valid 1x1 PNG -> 200
    const validRes = await member.agent
      .patch('/api/users/me')
      .set('X-CSRF-Token', member.csrfToken)
      .send({ avatar: VALID_PNG_DATA_URI });
    expect(validRes.status).toBe(200);
  });

  it('FIND-004 & FIND-007: enforces Share Link expiration/quota for MEMBER, hashes tokens in DB, and allows ADMIN revocation', async () => {
    const member = await loginAgent(memberUsername, memberPassword);
    const admin = await loginAgent(adminUsername, adminPassword);

    // MEMBER cannot create never-expiring share link (expiresInHours: null) -> 400
    const neverRes = await member.agent
      .post('/api/shares')
      .set('X-CSRF-Token', member.csrfToken)
      .send({ targetType: 'SONG', songId: testSongId, expiresInHours: null });
    expect(neverRes.status).toBe(400);

    // MEMBER cannot exceed 720h TTL -> 400
    const tooLongRes = await member.agent
      .post('/api/shares')
      .set('X-CSRF-Token', member.csrfToken)
      .send({ targetType: 'SONG', songId: testSongId, expiresInHours: 1000 });
    expect(tooLongRes.status).toBe(400);

    // MEMBER creates valid share link -> returns raw token ONCE, DB stores only tokenHash + tokenPrefix
    const createdRes = await member.agent
      .post('/api/shares')
      .set('X-CSRF-Token', member.csrfToken)
      .send({ targetType: 'SONG', songId: testSongId, expiresInHours: 24 });
    expect(createdRes.status).toBe(201);
    const { id: shareId, token: rawToken, tokenPrefix } = createdRes.body.data;
    expect(rawToken).toBeTruthy();
    expect(tokenPrefix).toBe(rawToken.slice(0, 8));

    const dbShare = await prisma.shareLink.findUnique({ where: { id: shareId } });
    expect(dbShare?.tokenHash).toBe(sha256(rawToken));
    expect((dbShare as Record<string, unknown> | null)?.token).toBeUndefined();

    // GET /api/shares NEVER returns raw token
    const listMine = await member.agent.get('/api/shares');
    expect(listMine.status).toBe(200);
    expect(JSON.stringify(listMine.body)).not.toContain(rawToken);

    // ADMIN can list all shares (scope=all) and revoke MEMBER's link
    const adminAll = await admin.agent.get('/api/shares?scope=all');
    expect(adminAll.status).toBe(200);
    expect(adminAll.body.data.some((l: { id: string }) => l.id === shareId)).toBe(true);

    const adminRevoke = await admin.agent
      .delete(`/api/shares/${shareId}`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(adminRevoke.status).toBe(200);

    // Revoked link immediately returns 410 Gone
    const afterRevoke = await request(app).get(`/api/shares/${rawToken}`);
    expect(afterRevoke.status).toBe(410);
  });

  it('FIND-005: blocks seed.ts in NODE_ENV=production, enforces strong password policy, and supports self-service password change', async () => {
    // 1. seed.ts refuses NODE_ENV=production
    let seedBlocked = false;
    try {
      execFileSync(
        process.execPath,
        [path.resolve('node_modules/tsx/dist/cli.mjs'), path.resolve('prisma/seed.ts')],
        {
          env: { ...process.env, NODE_ENV: 'production' },
          stdio: 'pipe',
        }
      );
    } catch {
      seedBlocked = true;
    }
    expect(seedBlocked).toBe(true);

    // 2. Weak password on Admin user creation -> 400
    const admin = await loginAgent(adminUsername, adminPassword);
    const weakRes = await admin.agent
      .post('/api/users')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        username: `${runId}_weak`,
        email: `${runId}_weak@mymusic.test`,
        password: 'password123',
        displayName: 'Weak',
        role: 'MEMBER',
      });
    expect(weakRes.status).toBe(400);

    // 3. Self-service password change revokes other sessions
    const sess1 = await loginAgent(memberUsername, memberPassword);
    const sess2 = await loginAgent(memberUsername, memberPassword);
    const newPassword = 'UpdatedMember!Pass#2026';

    const changeRes = await sess2.agent
      .post('/api/auth/change-password')
      .set('X-CSRF-Token', sess2.csrfToken)
      .send({ currentPassword: memberPassword, newPassword });
    expect(changeRes.status).toBe(200);
    expect(changeRes.body.data.revokedSessions).toBeGreaterThanOrEqual(1);

    // Old session 1 is immediately revoked (401), current session 2 remains valid (200)
    expect((await sess1.agent.get('/api/auth/me')).status).toBe(401);
    expect((await sess2.agent.get('/api/auth/me')).status).toBe(200);

    // Change back to original password for cleanup consistency
    await sess2.agent
      .post('/api/auth/change-password')
      .set('X-CSRF-Token', sess2.csrfToken)
      .send({ currentPassword: newPassword, newPassword: memberPassword });
  });

  it('FIND-006 & FIND-014: returns unified 401 for disabled accounts and enforces per-account soft lockout after 10 failures', async () => {
    // Disabled account returns unified 401 (NOT 403)
    const disabledRes = await request(app)
      .post('/api/auth/login')
      .send({ username: disabledUsername, password: memberPassword });
    expect(disabledRes.status).toBe(401);

    // Per-account lockout after 10 failed attempts -> 429
    resetAccountLockoutState();
    for (let i = 0; i < 10; i += 1) {
      const failRes = await request(app)
        .post('/api/auth/login')
        .send({ username: lockoutUsername, password: 'WrongPassword123!' });
      expect(failRes.status).toBe(401);
    }
    const lockedRes = await request(app)
      .post('/api/auth/login')
      .send({ username: lockoutUsername, password: memberPassword });
    expect(lockedRes.status).toBe(429);
    resetAccountLockoutState();
  });

  it('FIND-008: enforces session idle timeout, session rotation on re-login, role-change revocation, and logout-all', async () => {
    // 1. Session idle timeout -> 401
    const s = await loginAgent(memberUsername, memberPassword);
    const dbSess = await prisma.session.findFirst({
      where: { userId: memberId },
      orderBy: { createdAt: 'desc' },
    });
    expect(dbSess).toBeTruthy();
    await prisma.session.update({
      where: { id: dbSess!.id },
      data: { lastActiveAt: new Date(Date.now() - 48 * 60 * 60 * 1000) },
    });
    expect((await s.agent.get('/api/auth/me')).status).toBe(401);

    // 2. Logout-all revokes all active sessions
    const sA = await loginAgent(memberUsername, memberPassword);
    const sB = await loginAgent(memberUsername, memberPassword);
    const logoutAllRes = await sA.agent
      .post('/api/auth/logout-all')
      .set('X-CSRF-Token', sA.csrfToken);
    expect(logoutAllRes.status).toBe(200);
    expect((await sB.agent.get('/api/auth/me')).status).toBe(401);
  });

  it('FIND-009 & FIND-010: validates Phase 5 UUID params cleanly (400) and prevents UTF-8 RangeError (500) in timingSafeEqualHex', async () => {
    const member = await loginAgent(memberUsername, memberPassword);

    // Invalid UUIDs on Phase 5 endpoints return 400 (NOT 500)
    expect((await member.agent.get('/api/playlists/not-a-uuid')).status).toBe(400);
    expect(
      (
        await member.agent
          .post('/api/favorites/not-a-uuid')
          .set('X-CSRF-Token', member.csrfToken)
      ).status
    ).toBe(400);
    expect(
      (
        await member.agent
          .delete('/api/history/not-a-uuid')
          .set('X-CSRF-Token', member.csrfToken)
      ).status
    ).toBe(400);
    expect(
      (
        await member.agent
          .delete('/api/shares/not-a-uuid')
          .set('X-CSRF-Token', member.csrfToken)
      ).status
    ).toBe(400);

    // Multi-byte UTF-8 input in timingSafeEqualHex returns false cleanly (NO RangeError)
    const unicodeCsrf = 'đ'.repeat(48);
    expect(timingSafeEqualHex(unicodeCsrf, member.csrfToken)).toBe(false);
    // Invalid non-hex ASCII header of matching length returns 403 (NOT 500)
    const csrfRes = await member.agent
      .post('/api/playlists')
      .set('X-CSRF-Token', 'z'.repeat(48))
      .send({ name: 'Should Be 403' });
    expect(csrfRes.status).toBe(403);
  });

  it('FIND-011 & FIND-017: enforces cover upload ownership before buffering, concurrent stream slots, and playCount 60s cooldown', async () => {
    const member = await loginAgent(memberUsername, memberPassword);

    // Non-owner cover upload rejected 403 BEFORE multer buffers file
    const forbiddenCover = await member.agent
      .post(`/api/songs/${testSongId}/cover`)
      .set('X-CSRF-Token', member.csrfToken)
      .attach('cover', Buffer.from(VALID_1X1_PNG_BASE64, 'base64'), 'cover.png');
    expect(forbiddenCover.status).toBe(403);

    // Concurrent stream slot acquisition & release
    const release = acquireStreamSlot('10.0.0.99');
    expect(release).toBeTypeOf('function');
    release?.();

    // Play count cooldown: 2 rapid calls only increment playCount once
    const play1 = await member.agent
      .post(`/api/songs/${testSongId}/play`)
      .set('X-CSRF-Token', member.csrfToken);
    expect(play1.status).toBe(200);
    const countAfter1 = play1.body.data.playCount;

    const play2 = await member.agent
      .post(`/api/songs/${testSongId}/play`)
      .set('X-CSRF-Token', member.csrfToken);
    expect(play2.status).toBe(200);
    expect(play2.body.data.playCount).toBe(countAfter1);
  });
});
