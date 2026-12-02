# MY MUSIC — SYSTEM ARCHITECTURE

**Phiên bản:** v1.0.0 (Post-Security Remediation)  
**Cập nhật:** 2026-12-02

---

## 1. Tổng quan kiến trúc (Cloud-Only, Online, 0 USD Target)

```mermaid
flowchart LR
    Client["Client (Browser Desktop / Mobile)<br/>React 19 + Vite SPA + HTML5 Audio"]
    Caddy["Caddy 2 (uid 1000, :80/:443)<br/>- Auto HTTPS Let's Encrypt<br/>- Static SPA (/srv/www)<br/>- Security Headers & CSP<br/>- Redacted JSON Access Log"]
    API["Express 5 API (uid 1001, internal:3001)<br/>- Auth / MFA / RBAC / CSRF<br/>- Upload Pipeline & Range 206 Stream<br/>- Rate Limit & Stream Concurrency Cap"]
    PG["PostgreSQL 17 (internal:5432)<br/>- Role: mymusic_app (DML-only)<br/>- Role: mymusic (DDL migrate only)"]
    Vol["Cloud Block Volume (/srv/mymusic/storage)<br/>- music/ covers/ temp/ quarantine/ trash/"]

    Client -->|HTTPS 443| Caddy
    Caddy -->|HTTP internal| API
    API -->|Prisma ORM| PG
    API -->|IStorageProvider| Vol
```

---

## 2. Frontend (`client/`)

- **Stack:** React 19, Vite 8, TypeScript strict, Tailwind CSS v4, Lucide Icons.
- **State Management:**
  - `AuthContext.tsx`: Khôi phục phiên qua `GET /api/auth/me` (HttpOnly cookie, không dùng `localStorage`), hỗ trợ trạng thái `mfaRequired` cho Admin TOTP/Recovery Code, quản lý hồ sơ & user Admin.
  - `MusicContext.tsx`: Đồng bộ 100% songs, albums, playlists, favorites, listening history, share links với PostgreSQL qua `services/api.ts` (tự động gắn `X-CSRF-Token`).
  - `audioEngine.ts`: Singleton `HTMLAudioElement` hỗ trợ Background Playback xuyên trang, seek, volume/mute, speed `0.5x–1.5x`, kiểm tra `canPlayType()`.
- **Routing & Views:** Home, Search, Songs, Albums, Album Detail, Playlists, Playlist Detail, Favorites, History, Upload (Admin-only), Admin Panel (Admin-only), Profile, Settings, và Public Shared View (`/share/:token`).

---

## 3. Backend (`server/`)

- **Kiến trúc phân lớp:** `routes/` → `middleware/` (Auth, MFA guard, RBAC, CSRF, RateLimit, Zod Validate, Multer) → `controllers/` → `services/` → `storage/` + `config/prisma.ts`.
- **Tổng số endpoints:** **60 REST endpoints** trên 9 routers (`/api/health`, `/api/auth`, `/api/users`, `/api/albums`, `/api/songs`, `/api/playlists`, `/api/favorites`, `/api/history`, `/api/shares`).
- **Tiện ích bảo mật lõi (`server/src/utils/`):**
  - `crypto.ts`: Argon2id (`65536 KiB / t=3 / p=1`), dummy Argon2id hash chống timing enumeration, `timingSafeEqualHex()` an toàn UTF-8.
  - `totp.ts`: RFC 6238 TOTP (HMAC-SHA1, Base32, ±1 step window, chống replay qua `mfaLastUsedStep`), AES-256-GCM mã hóa secret, 8 single-use recovery codes.
  - `fileValidation.ts`: Kiểm tra magic bytes (`file-type` + fallback), `music-metadata`, SHA-256, `validateImageBuffer()` + pixel decompression bomb guard (`<= 4096x4096`), `validateDataUriImage()` (`<= 256KB`, chỉ JPEG/PNG/WebP).
  - `passwordPolicy.ts`: Tối thiểu 8 ký tự (`MEMBER`) / 12 ký tự (`ADMIN`), chặn mật khẩu phổ biến.
  - `streamLimiter.ts`: Giới hạn tối đa 6 luồng streaming đồng thời / IP (`MAX_CONCURRENT_STREAMS_PER_IP`).
  - `securityLog.ts`: Structured security audit logger (`[SECURITY] <EVENT> ...`), không ghi secrets/tokens.

---

## 4. Database (`server/prisma/schema.prisma`)

10 bảng nghiệp vụ + `_prisma_migrations` trên PostgreSQL 17:
- `users` (UUID PK, Argon2id `password_hash`, `mfa_enabled`, `mfa_secret_enc`, `mfa_pending_secret_enc`, `mfa_last_used_step`).
- `sessions` (SHA-256 `token_hash`, `csrf_token`, `mfa_pending`, `mfa_attempts`, `last_active_at`, `expires_at`).
- `mfa_recovery_codes` (SHA-256 `code_hash`, `used_at`, FK cascade).
- `albums`, `songs` (FK `ON DELETE SET NULL` từ `Album -> Song`, lưu `storage_path` nội bộ & SHA-256 `checksum`).
- `playlists`, `playlist_songs` (unique `[playlist_id, song_id]`, thứ tự `position`).
- `favorites` (unique `[user_id, song_id]`).
- `listening_history` (ngưỡng nghe `min(30s, 50%)` + cooldown 60s).
- `share_links` (SHA-256 `token_hash`, `token_prefix`, `is_active`, `expires_at`, `revoked_at`).

---

## 5. Storage & Streaming

- **Storage (`server/src/storage/filesystem.storage.ts`):** Lưu ngoài public web root tại `STORAGE_ROOT` (`/srv/mymusic/storage`), tên file UUID, `resolveSafePath()` chặn tuyệt đối path traversal & null bytes, tự dọn `temp/upload-*.tmp` quá 1 giờ (`server.ts`).
- **Streaming (`utils/httpRange.ts` + `song.controller.ts` + `share.controller.ts`):** Đọc trực tiếp từ đĩa bằng stream 64KB (`highWaterMark`), hỗ trợ RFC 9110 single byte range (`206 Partial Content` / `200 OK` / `416 Range Not Satisfiable`), hủy FD ngay khi client ngắt kết nối (`aborted`/`close`/`finish`).

---

## 6. Deployment Stack (`docker-compose.yml`)

- `postgres` (`postgres:17.4-alpine`, internal network only, khởi tạo role DML-only `mymusic_app` qua `deploy/postgres-init/01-create-app-role.sh`).
- `migrate` (one-shot job `target: migrator`, chạy binary Prisma đã khóa phiên bản bằng role DDL `mymusic`, không dùng `npx` tải động).
- `backend` (`node:22.14-alpine`, `target: runner`, `uid 1001`, kết nối DB bằng `mymusic_app`, `read_only: true`, `cap_drop: [ALL]`).
- `caddy` (`caddy:2.9.1-alpine`, `uid 1000`, `cap_drop: [ALL]` + `NET_BIND_SERVICE`, `read_only: true`, Automatic HTTPS + redact share tokens trong access log).
