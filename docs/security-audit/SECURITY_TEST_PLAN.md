# MY MUSIC — SECURITY TEST PLAN & API AUTHORIZATION MATRIX

**Ngày lập:** 2026-12-02  
**Tiêu chuẩn:** OWASP ASVS 5.0.0 & OWASP WSTG v4.2  
**Nguyên tắc an toàn:** Không chạy kiểm thử gây gián đoạn dịch vụ, làm cạn tài nguyên, upload payload độc hại thật hoặc thay đổi dữ liệu trên Production. Toàn bộ đánh giá trong giai đoạn này dựa trên Static Code Audit (SAST thủ công), kiểm tra cấu hình IaC, kết quả `npm audit`, và đối chiếu 31 test tự động đã chạy trong môi trường Local/Test (`api.test.ts`, `phase3.upload.test.ts`, `phase4.streaming.test.ts`, `phase5.features.test.ts`, `phase7.security.test.ts`).

---

## 1. Phạm vi kiểm thử (10 Khu vực)

1. **Authentication & Password Security:** Argon2id, login rate-limit, enumeration, account disabled, MFA, password policy.
2. **Session & CSRF Management:** Token entropy, SHA-256 storage, HttpOnly/Secure/SameSite, expiry, idle timeout, fixation, CSRF validation.
3. **Authorization, RBAC & IDOR:** Toàn bộ 53 API endpoints, ranh giới `ADMIN` vs `MEMBER` vs `Guest`, dữ liệu chung vs dữ liệu riêng tư.
4. **File Upload & Storage:** Extension, MIME, magic bytes, file size, filename/path traversal, UUID naming, SHA-256 deduplication, temp/trash handling.
5. **Music Streaming Security:** Auth/ownership, deleted songs, Range validation (`206`/`200`/`416`), FD cleanup, concurrency.
6. **Share Link Security:** Token entropy/storage, expiry/revocation (`410 Gone`), resource scoping (anti-IDOR), rate limiting, log leakage.
7. **API & Web Security:** SQLi, XSS, CORS, CSP, Security Headers, mass assignment, error handling, parameter validation.
8. **Database & PostgreSQL Security:** Network exposure, roles/least privilege, backups, connection security.
9. **Docker & Cloud Infrastructure:** Non-root, capabilities, read-only FS, image pinning, UFW/SSH scripts, Caddy reverse proxy.
10. **Secrets & Supply Chain:** `.env`, Git history, frontend bundle, `npm audit`, runtime dependency behavior.

---

## 2. Ma trận phân quyền toàn bộ 53 API Endpoints (Source Code Verified)

> **Lưu ý mô hình nghiệp vụ (Phase 4–5):**  
> - **Kho nhạc chung (Shared Library):** Mọi tài khoản đã đăng nhập (`ADMIN` & `MEMBER`) được đọc/nghe `songs` và `albums` đang hoạt động (`!isDeleted`). Chỉ `ADMIN` được upload/tạo/khôi phục/xóa vĩnh viễn bài hát; chỉ chủ sở hữu hoặc `ADMIN` được sửa/xóa bài hát/album của mình.  
> - **Dữ liệu riêng tư (Private Data):** `playlists`, `favorites`, `listening_history`, và quản lý `share_links` hoàn toàn riêng tư theo `ownerId === req.user.id`.

| # | Endpoint | Method | Auth | Required Role | Ownership / Scope | Expected Status | Kết quả kiểm tra Source Code |
|---|---|---|---|---|---|---|---|
| 1 | `/api/health` | GET | No | Public | System health | 200 / 503 | PASS — Kiểm tra DB + Storage, không lộ secret |
| 2 | `/api/auth/login` | POST | No | Public | N/A | 200 / 401 / 429 | **ISSUE (`FIND-006`, `FIND-001`)** — Trả `403` cho disabled trước verify password; timing side-channel; thiếu MFA |
| 3 | `/api/auth/logout` | POST | Yes + CSRF | Any | Own session | 200 / 401 / 403 | PASS — Xóa session DB + clear cookies |
| 4 | `/api/auth/me` | GET | Yes | Any | Own session | 200 / 401 | PASS — Trả `serializeUser` (không có `passwordHash`) |
| 5 | `/api/users/me` | GET | Yes | Any | `req.user.id` | 200 / 401 | PASS |
| 6 | `/api/users/me` | PATCH | Yes + CSRF | Any | `req.user.id` | 200 / 400 | **ISSUE (`FIND-003`)** — Chống mass assignment `role`/`status`, nhưng `avatar` nhận chuỗi bất kỳ 2MB |
| 7 | `/api/users` | GET | Yes | `ADMIN` | All users | 200 / 403 | PASS — `requireRole(ADMIN)` |
| 8 | `/api/users` | POST | Yes + CSRF | `ADMIN` | Admin create | 201 / 403 / 409 | **ISSUE (`FIND-005`)** — Password tối thiểu chỉ 6 ký tự |
| 9 | `/api/users/:id/role` | PATCH | Yes + CSRF | `ADMIN` | Not self-demote | 200 / 400 / 403 | **ISSUE (`FIND-008`)** — Chặn tự hạ quyền, nhưng không thu hồi session của user bị đổi quyền |
| 10 | `/api/users/:id/status` | PATCH | Yes + CSRF | `ADMIN` | Not self-disable | 200 / 400 / 403 | PASS — Thu hồi toàn bộ session ngay khi `DISABLED` |
| 11 | `/api/users/:id` | DELETE | Yes + CSRF | `ADMIN` | Not self-delete | 200 / 400 / 403 | **ISSUE (`FIND-017`)** — Cascade xóa `Song` không dọn file vật lý |
| 12 | `/api/albums` | GET | Yes | Any | Shared Library | 200 / 401 | PASS |
| 13 | `/api/albums/:id` | GET | Yes | Any | Shared Library | 200 / 404 | PASS — Validate UUID |
| 14 | `/api/albums/:id/songs` | GET | Yes | Any | Shared Library | 200 / 404 | PASS — Ẩn bài `isDeleted` |
| 15 | `/api/albums` | POST | Yes + CSRF | Any | `ownerId = actor.id` | 201 / 400 | **ISSUE (`FIND-003`)** — `coverPath` không validate scheme/MIME |
| 16 | `/api/albums/:id` | PATCH | Yes + CSRF | Owner / `ADMIN` | `album.ownerId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-003`)** — Check ownership đúng, nhưng `coverPath` chưa validate |
| 17 | `/api/albums/:id` | DELETE | Yes + CSRF | Owner / `ADMIN` | `album.ownerId === actor.id` | 200 / 403 / 404 | PASS — `ON DELETE SET NULL` giữ nguyên bài hát |
| 18 | `/api/songs` | GET | Yes | Any | Shared (`!isDeleted`; `includeDeleted` chỉ `ADMIN`) | 200 / 401 | PASS — `serializeSong` ẩn `storagePath` |
| 19 | `/api/songs/upload` | POST | Yes + CSRF | `ADMIN` | `ownerId = actor.id` | 201 / 403 / 409 | **ISSUE (`FIND-009`, `FIND-011`)** — Cover đọc 100MB vào RAM, rò file tạm khi thiếu audio, override không qua Zod |
| 20 | `/api/songs/upload/batch` | POST | Yes + CSRF | `ADMIN` | `ownerId = actor.id` | 201 / 200 / 403 | **ISSUE (`FIND-009`)** — `metadata` overrides không validate bằng Zod |
| 21 | `/api/songs/:id` | GET | Yes | Any | Shared (`!isDeleted` trừ `ADMIN`) | 200 / 404 | PASS |
| 22 | `/api/songs` | POST | Yes + CSRF | `ADMIN` | `ownerId = actor.id` | 201 / 403 | **ISSUE (`FIND-003`)** — `coverPath` không validate |
| 23 | `/api/songs/:id` | PATCH | Yes + CSRF | Owner / `ADMIN` | `song.ownerId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-003`)** — Check ownership đúng; `coverPath` chưa validate |
| 24 | `/api/songs/:id/album` | PATCH | Yes + CSRF | Owner / `ADMIN` | Song & Album ownership | 200 / 403 / 404 | PASS — Kiểm tra cả quyền sở hữu bài hát & album đích |
| 25 | `/api/songs/:id/stream` | GET | Yes | Any | Shared (`!isDeleted`) | 200 / 206 / 416 / 404 | **ISSUE (`FIND-011`)** — Auth + Range + cleanup tốt, nhưng thiếu giới hạn kết nối đồng thời |
| 26 | `/api/songs/:id/play` | POST | Yes + CSRF | Any | Shared (`!isDeleted`) | 200 / 404 | **ISSUE (`FIND-017`)** — Thiếu cooldown chống spam `playCount` |
| 27 | `/api/songs/:id/cover` | GET | Yes | Any | Shared (`!isDeleted` trừ `ADMIN`) | 200 / 404 | PASS — Không lộ physical path |
| 28 | `/api/songs/:id/cover` | POST | Yes + CSRF | Owner / `ADMIN` | `song.ownerId === actor.id` | 200 / 403 | **ISSUE (`FIND-011`)** — `multer.memoryStorage()` đọc 5MB vào RAM trước khi kiểm tra ownership |
| 29 | `/api/songs/:id/cover` | DELETE | Yes + CSRF | Owner / `ADMIN` | `song.ownerId === actor.id` | 200 / 403 | PASS |
| 30 | `/api/songs/:id` | DELETE | Yes + CSRF | Owner (soft) / `ADMIN` (permanent) | `song.ownerId === actor.id` | 200 / 403 / 404 | PASS — Soft delete chuyển `trash/`; permanent chỉ `ADMIN` |
| 31 | `/api/songs/:id/restore` | POST | Yes + CSRF | `ADMIN` | Admin only | 200 / 403 / 404 | PASS |
| 32 | `/api/playlists` | GET | Yes | Any | `ownerId = actor.id` | 200 / 401 | PASS — Cô lập tuyệt đối |
| 33 | `/api/playlists` | POST | Yes + CSRF | Any | `ownerId = actor.id` | 201 / 400 | **ISSUE (`FIND-003`)** — `coverPath` không validate |
| 34 | `/api/playlists/:id` | GET | Yes | Owner | `playlist.ownerId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-009`)** — Cô lập đúng, nhưng thiếu `validateParams(uuid)` |
| 35 | `/api/playlists/:id` | PATCH | Yes + CSRF | Owner | `playlist.ownerId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-003`, `FIND-009`)** |
| 36 | `/api/playlists/:id` | DELETE | Yes + CSRF | Owner | `playlist.ownerId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-009`)** — Thiếu `validateParams(uuid)` |
| 37 | `/api/playlists/:id/songs` | POST | Yes + CSRF | Owner | `playlist.ownerId === actor.id` | 201 / 403 / 409 | **ISSUE (`FIND-009`)** — Thiếu `validateParams(uuid)` cho `:id` |
| 38 | `/api/playlists/:id/songs/:songId` | DELETE | Yes + CSRF | Owner | `playlist.ownerId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-009`)** — Thiếu `validateParams(uuid)` cho `:id` và `:songId` |
| 39 | `/api/playlists/:id/reorder` | PATCH | Yes + CSRF | Owner | `playlist.ownerId === actor.id` | 200 / 400 / 403 | **ISSUE (`FIND-009`)** — Thiếu `validateParams(uuid)` |
| 40 | `/api/favorites` | GET | Yes | Any | `userId = actor.id` | 200 / 401 | PASS — Cô lập tuyệt đối |
| 41 | `/api/favorites/:songId` | POST | Yes + CSRF | Any | `userId = actor.id` | 201 / 404 / 409 | **ISSUE (`FIND-009`)** — Thiếu `validateParams(uuid)` |
| 42 | `/api/favorites/:songId` | DELETE | Yes + CSRF | Any | `userId = actor.id` | 200 / 404 | **ISSUE (`FIND-009`)** — Thiếu `validateParams(uuid)` |
| 43 | `/api/history` | GET | Yes | Any | `userId = actor.id` | 200 / 401 | PASS — Cô lập tuyệt đối |
| 44 | `/api/history` | POST | Yes + CSRF | Any | `userId = actor.id` | 201 / 200 / 404 | PASS — Có ngưỡng nghe & cooldown 60s |
| 45 | `/api/history` | DELETE | Yes + CSRF | Any | `userId = actor.id` | 200 / 401 | PASS — Chỉ xóa của `actor.id` |
| 46 | `/api/history/:id` | DELETE | Yes + CSRF | Owner | `entry.userId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-009`)** — Check ownership đúng, thiếu `validateParams(uuid)` |
| 47 | `/api/shares` | GET | Yes | Any | `ownerId = actor.id` | 200 / 401 | PASS — Chỉ trả link của chính mình |
| 48 | `/api/shares` | POST | Yes + CSRF | Any | Playlist: Owner; Song: Any | 201 / 403 / 404 | **ISSUE (`FIND-004`, `FIND-007`)** — Member share được mọi bài hát không giới hạn; token lưu plaintext |
| 49 | `/api/shares/:id` | PATCH | Yes + CSRF | Owner | `share.ownerId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-009`)** — Thiếu `validateParams(uuid)` |
| 50 | `/api/shares/:id` | DELETE | Yes + CSRF | Owner | `share.ownerId === actor.id` | 200 / 403 / 404 | **ISSUE (`FIND-009`, `FIND-004`)** — Thiếu `validateParams(uuid)`; Admin không thu hồi được link của Member |
| 51 | `/api/shares/:token` | GET | No | Public (Token) | Scoped to target | 200 / 404 / 410 / 429 | **ISSUE (`FIND-007`, `FIND-003`)** — Token lộ trong Caddy log; trả `coverPath` thô |
| 52 | `/api/shares/:token/stream/:songId` | GET | No | Public (Token) | Strictly scoped `songId` | 200 / 206 / 403 / 410 | **ISSUE (`FIND-009`, `FIND-011`)** — Chống IDOR đúng (`403`), nhưng thiếu UUID check & concurrency cap |
| 53 | `/api/shares/:token/cover/:songId` | GET | No | Public (Token) | Strictly scoped `songId` | 200 / 403 / 410 | **ISSUE (`FIND-009`, `FIND-016`)** — Chống IDOR đúng, nhưng `Cache-Control: public, max-age=300` |

---

## 4. Endpoints bổ sung sau Phase Security Remediation (+7 Endpoints → Tổng 60 Endpoints)

| # | Endpoint | Method | Auth | Required Role | Ownership / Scope | Expected Status | Kết quả kiểm thử |
|---|---|---|---|---|---|---|---|
| 54 | `/api/auth/logout-all` | POST | Yes + CSRF | Any | `req.user.id` | 200 / 401 / 403 | **PASS** (`phase9.remediation.test.ts`) |
| 55 | `/api/auth/change-password` | POST | Yes + CSRF + RateLimit | Any | `req.user.id` | 200 / 400 / 401 / 429 | **PASS** (`phase9.remediation.test.ts`) |
| 56 | `/api/auth/mfa/setup` | POST | Yes (allow `mfa_pending`) + CSRF | `ADMIN` | `req.user.id` | 200 / 403 | **PASS** (`phase9.remediation.test.ts`) |
| 57 | `/api/auth/mfa/confirm` | POST | Yes (allow `mfa_pending`) + CSRF + RateLimit | `ADMIN` | `req.user.id` | 200 / 400 / 403 | **PASS** (`phase9.remediation.test.ts`) |
| 58 | `/api/auth/mfa/verify` | POST | Yes (allow `mfa_pending`) + CSRF + RateLimit | Any (`mfa_pending`) | Own pending session | 200 / 401 / 429 | **PASS** (`phase9.remediation.test.ts`) |
| 59 | `/api/auth/mfa/disable` | POST | Yes + CSRF + RateLimit | `ADMIN` | `req.user.id` | 200 / 401 / 403 | **PASS** (`phase9.remediation.test.ts`) |
| 60 | `/api/shares?scope=all` | GET | Yes | `ADMIN` | All users' share links | 200 / 403 | **PASS** (`phase9.remediation.test.ts`) |

---

## 3. Tiêu chí đánh giá kết quả Test Case

- **PASS:** Kiểm soát bảo mật hoạt động đúng theo thiết kế & xác nhận qua source code / automated test.
- **PARTIAL / FAIL:** Phát hiện lỗ hổng hoặc thiếu kiểm soát (`FIND-xxx`), cần khắc phục trong Phase Security Remediation.
- **NOT VERIFIED:** Không thể kiểm chứng thực tế vì hạ tầng Cloud/Production chưa triển khai.
