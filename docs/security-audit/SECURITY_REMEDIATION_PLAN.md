# MY MUSIC — SECURITY REMEDIATION PLAN

**Ngày lập:** 2026-12-02  
**Trạng thái:** **EXECUTED (Phase Security Remediation hoàn tất trên Source Code & IaC — 39/39 tests PASS; chờ xác minh 7 mục OCI VM `NV-01`–`NV-07` khi triển khai)**  

---

## 0. Database Migration Safety & Rollback Plan (`20261202112000_security_remediation`)

- **Migration file:** `server/prisma/migrations/20261202112000_security_remediation/migration.sql`
- **Tính an toàn dữ liệu:** 100% không xóa dữ liệu người dùng; tự động backfill `share_links.token_hash` (SHA-256) và `token_prefix` từ cột `token` hiện có bằng hàm `sha256()` nội sinh của PostgreSQL 17 trước khi xóa cột plaintext `token`.
- **Lệnh triển khai Production an toàn (chạy bởi người dùng trên OCI VM):**
  ```bash
  # 1. Sao lưu mã hóa trước khi migrate
  bash scripts/backup.sh
  # 2. Chạy one-shot migration container (dùng Prisma CLI đã khóa phiên bản, không dùng npx runtime)
  docker compose --env-file .env.production run --rm migrate
  # 3. Khởi động lại backend & caddy
  docker compose --env-file .env.production up -d --build
  ```
- **Hướng dẫn Rollback an toàn:** Khôi phục từ bản dump ngay trước migration bằng `bash scripts/restore.sh <backup_file.dump.enc> --confirm`, hoặc rollback schema thủ công (`DROP TABLE mfa_recovery_codes; ALTER TABLE sessions DROP COLUMN mfa_pending, DROP COLUMN mfa_attempts, DROP COLUMN last_active_at; ALTER TABLE users DROP COLUMN mfa_enabled, DROP COLUMN mfa_secret_enc, DROP COLUMN mfa_pending_secret_enc, DROP COLUMN mfa_last_used_step;`). *(Lưu ý: cột `share_links.token` plaintext không thể đảo ngược từ SHA-256 — cần khôi phục từ backup trước migration nếu muốn quay về schema cũ.)*

---

## 1. Chiến lược ưu tiên khắc phục

- **P0 (Blocker trước khi mở Production ra Internet):** Toàn bộ 5 lỗ hổng **HIGH** (`FIND-001` – `FIND-005`) và xác minh 7 mục `NOT VERIFIED` trên OCI Cloud VM.
- **P1 (Quan trọng — Phase Security Remediation):** Toàn bộ 9 lỗ hổng **MEDIUM** (`FIND-006` – `FIND-014`).
- **P2 (Hardening bổ sung):** 5 lỗ hổng **LOW** (`FIND-015` – `FIND-019`).
- **P3 (Cải tiến dài hạn):** 3 mục **INFORMATIONAL** (`FIND-020` – `FIND-022`).

---

## 2. Kế hoạch chi tiết theo thứ tự ưu tiên

### Priority P0 — Bắt buộc trước Production Launch (HIGH)

| Thứ tự | Finding | Hành động khắc phục cụ thể | File ảnh hưởng | Kiểm chứng sau sửa |
|---|---|---|---|---|
| **P0-1** | `FIND-002` | Nâng cấp `zod` lên bản đã vá (`>=4.6.6` hoặc bản vá tương thích), cập nhật `vitest` & `prisma` trong `devDependencies` đạt `0 High/Critical` trên `npm audit`. Sửa `server/Dockerfile` + `docker-entrypoint.sh` để chạy migration từ binary đã đóng gói (hoặc init job riêng), **tuyệt đối không** để `npx` tải package từ Internet khi container khởi động. | `server/package.json`, `server/package-lock.json`, `server/Dockerfile`, `server/docker-entrypoint.sh` | `npm audit --omit=dev` = 0 vuln; test boot container khi ngắt mạng outbound (`--network=none` sau build). |
| **P0-2** | `FIND-003` | Chặn tuyệt đối `data:image/svg+xml` và URL ngoài trong `avatar` / `coverPath`. Tốt nhất chuyển sang upload file qua `validateImageBuffer()` (chỉ JPEG/PNG/WebP magic bytes); nếu tạm giữ data-URI thì chỉ cho `^data:image\/(jpeg\|png\|webp);base64,` và giới hạn `<= 256KB`. Đồng bộ bộ lọc trong `serializePublicSong()` của `share.service.ts`. | `user.validator.ts`, `album.validator.ts`, `song.validator.ts`, `playlist.validator.ts`, `share.service.ts` | `SEC-017`, `SEC-027` PASS; gửi `data:image/svg+xml` trả `400`. |
| **P0-3** | `FIND-005` | Thêm guard chặn `server/prisma/seed.ts` chạy khi `NODE_ENV === 'production'`. Nâng `adminCreateUserSchema.password` tối thiểu `8` ký tự (`12` ký tự cho `ADMIN`) kèm kiểm tra danh sách mật khẩu phổ biến. Bổ sung API `POST /api/auth/change-password` (yêu cầu mật khẩu cũ + CSRF + rate limit + thu hồi toàn bộ phiên cũ). | `server/prisma/seed.ts`, `user.validator.ts`, `auth.routes.ts`, `auth.service.ts` | Chạy `NODE_ENV=production npm run db:seed` bị từ chối exit 1; mật khẩu <8 ký tự trả `400`. |
| **P0-4** | `FIND-004` | Kiểm soát quyền chia sẻ kho nhạc chung: (1) Cho phép `ADMIN` liệt kê và thu hồi bất kỳ `ShareLink` nào; (2) Giới hạn số lượng Share Link hoạt động mỗi `MEMBER` (VD: tối đa 20) và thời hạn tối đa (VD: 30 ngày); (3) Cân nhắc chỉ cho `ADMIN`/chủ sở hữu bài hát tạo share link công khai cho bài hát. | `share.service.ts`, `share.routes.ts`, `share.validator.ts` | `SEC-025` PASS; `ADMIN` thu hồi được link của `MEMBER`; vượt quota trả `429`/`400`. |
| **P0-5** | `FIND-001` | Triển khai MFA TOTP (RFC 6238) bắt buộc cho vai trò `ADMIN`: trường `mfaEnabled`, `mfaSecretEnc` (AES-256-GCM), bảng `MfaRecoveryCode` (Argon2id/SHA-256 single-use), luồng `POST /api/auth/mfa/setup`, `verify`, `disable`, rate-limit OTP 5 lần/15 phút, và phiên tạm `mfa_pending` không được gọi bất kỳ API nào khác. | `schema.prisma`, `auth.service.ts`, `auth.routes.ts`, `middleware/auth.ts`, Frontend Login/Profile | Admin chưa nhập OTP không gọi được `/api/users` (`401`/`403`); recovery code dùng 1 lần. |

---

### Priority P1 — Khắc phục trong Phase Security Remediation (MEDIUM)

| Thứ tự | Finding | Hành động khắc phục cụ thể | File ảnh hưởng | Kiểm chứng sau sửa |
|---|---|---|---|---|
| **P1-1** | `FIND-010` | Sửa `timingSafeEqualHex()` kiểm tra `bufA.length !== bufB.length` sau khi tạo Buffer (và kiểm tra hex format) để không ném `RangeError` (500). | `server/src/utils/crypto.ts` | `SEC-010` PASS (UTF-8 đa byte 48 ký tự trả `403`). |
| **P1-2** | `FIND-009` | Gắn `validateParams(uuidParamSchema)` cho toàn bộ `:id` và `:songId` trên `playlist.routes.ts`, `favorite.routes.ts`, `history.routes.ts`, `share.routes.ts`. Validate `override` của `uploadSingle`/`uploadBatch` bằng Zod. Bắt `P2023`/`P2000` trả `400` trong `errorHandler.ts`. | `playlist/favorite/history/share.routes.ts`, `song.controller.ts`, `errorHandler.ts` | Truyền non-UUID vào tất cả 12 endpoints trả `400`, không còn `500`. |
| **P1-3** | `FIND-006` | Luôn thực thi `verifyPassword()` với dummy Argon2id hash khi `!user`; chỉ kiểm tra `user.status !== ACTIVE` **sau** khi mật khẩu đúng và trả thông điệp/status đồng nhất `401` (hoặc không lộ trạng thái trước khi verify pass). | `server/src/services/auth.service.ts` | `SEC-015` PASS (401 đồng nhất, thời gian phản hồi tương đương). |
| **P1-4** | `FIND-008` | Thêm `lastActiveAt` và idle timeout trên `Session` (2h–4h cho `ADMIN`, 24h cho `MEMBER`); hủy session cookie cũ khi re-login; giới hạn tối đa 5 phiên đồng thời/user; thu hồi session khi `updateRole()` thay đổi quyền; bổ sung `POST /api/auth/logout-all`. | `schema.prisma`, `middleware/auth.ts`, `auth.service.ts`, `user.service.ts` | `SEC-011`, `SEC-012`, `SEC-013` PASS. |
| **P1-5** | `FIND-007` | Cấu hình Caddy `format filter` để redact segment token trên `/api/shares/*` và `/share/*` trong `/data/logs/access.log`. Lưu `tokenHash` (SHA-256) + `tokenPrefix` trong bảng `share_links` thay vì plaintext token. | `deploy/Caddyfile`, `schema.prisma`, `share.service.ts` | Kiểm tra log Caddy không chứa token thật; DB không lưu raw token. |
| **P1-6** | `FIND-011` | Kiểm tra ownership bài hát **trước** `coverUploadMiddleware`; kiểm tra `coverFile.size <= MAX_COVER_SIZE_MB` trước `readFile` và luôn dọn file tạm trong `finally`; thêm giới hạn số stream mở đồng thời mỗi IP (VD: 5); thêm startup/interval job dọn `storage/temp/*.tmp` quá 1h và kiểm tra disk free space. | `song.routes.ts`, `song.controller.ts`, `share.controller.ts`, `upload.service.ts` | `SEC-018`, `SEC-035` PASS. |
| **P1-7** | `FIND-014` | Bổ sung per-account failed-login tracker (khóa mềm / backoff theo username sau 10 lần sai liên tiếp trong 15 phút, kết hợp IP rate limiter). | `server/src/services/auth.service.ts`, `middleware/rateLimit.ts` | `SEC-014` PASS (distributed brute-force bị chặn). |
| **P1-8** | `FIND-012` | Tạo PostgreSQL role ít quyền nhất (`mymusic_app`: chỉ `SELECT/INSERT/UPDATE/DELETE`) cho runtime Backend và role riêng cho migration. Bổ sung mã hóa `age`/`gpg` cho file dump/tar trong `scripts/backup.sh` + đẩy off-site lên OCI Object Storage (20GB Always Free). | `docker-compose.yml`, `scripts/backup.sh`, `scripts/restore.sh`, init SQL | `SEC-030`, `SEC-034` PASS; `mymusic_app` không có quyền `SUPERUSER`/`CREATE`. |
| **P1-9** | `FIND-013` | Pin version + SHA256 digest cho `postgres`, `node`, `caddy`; bật `cap_drop: [ALL]`, `read_only: true` + `tmpfs: /tmp`, `pids_limit`, `mem_limit`/`cpus` trong `docker-compose.yml`; chạy Caddy bằng non-root user. | `docker-compose.yml`, `server/Dockerfile`, `client/Dockerfile` | `SEC-031` PASS (`docker inspect` xác nhận). |

---

### Priority P2 — Hardening bổ sung (LOW)

| Thứ tự | Finding | Hành động khắc phục | File ảnh hưởng |
|---|---|---|---|
| **P2-1** | `FIND-015` | Sửa `scripts/duckdns-update.sh` truyền URL qua `curl -K -` (stdin) để không lộ `DUCKDNS_TOKEN` trong `ps aux`. | `scripts/duckdns-update.sh` |
| **P2-2** | `FIND-016` | Đổi `Cache-Control` của `getPublicCover()` từ `public, max-age=300` sang `private, no-store`. | `server/src/controllers/share.controller.ts` |
| **P2-3** | `FIND-017` | Thêm cooldown 60s cho `POST /api/songs/:id/play`; trong `deleteUser()` chuyển quyền sở hữu bài hát sang Admin hoặc dọn sạch file vật lý không còn tham chiếu. | `song.service.ts`, `user.service.ts` |
| **P2-4** | `FIND-018` | Đặt `CORP: same-origin` ở production; giới hạn Caddy `max_size 512MB` chỉ riêng `/api/songs/upload*` (`4MB` cho các `/api/*` khác); chỉ gửi HSTS khi dùng HTTPS thật. | `server/src/app.ts`, `deploy/Caddyfile` |
| **P2-5** | `FIND-019` | Xóa gợi ý `(vd: admin, user, user2)` khỏi `LoginPage.tsx:94`; bổ sung structured security audit log cho sự kiện quản trị (role/status/delete user, permanent delete song, share create/revoke, CSRF fail). | `client/src/pages/LoginPage.tsx`, `server/src/services/*.ts`, `middleware/auth.ts` |

---

### Priority P3 — Cải tiến dài hạn (INFORMATIONAL)

- **P3-1 (`FIND-020`):** Cân nhắc đổi tên cookie sang `__Host-mymusic_session` khi `COOKIE_SECURE=true` và thay thế dần inline style để loại bỏ `'unsafe-inline'` trong `style-src`.
- **P3-2 (`FIND-021`):** Kiểm tra loại bỏ video track khi upload `video/mp4` dưới đuôi `.m4a`; thêm tùy chọn ẩn `sharedBy` trên Share Link.
- **P3-3 (`FIND-022`):** Khi mở rộng nhiều replica, chuyển `express-rate-limit` sang Redis hoặc PostgreSQL store.

---

## 3. Danh mục xác minh bắt buộc trên Cloud VM khi Go-Live (`NV-01` → `NV-07`)

1. Chạy `sudo bash scripts/security-hardening-vm.sh <admin-ip>/32` và kiểm tra từ bên ngoài (`nmap`/port scan hợp pháp) chỉ mở `22`, `80`, `443`.
2. Xác minh SSH chỉ cho phép key (`PermitRootLogin no`, `PasswordAuthentication no`).
3. Xác minh `chmod 600 .env.production`, `chmod 700 /srv/mymusic/backups`, bật `unattended-upgrades`.
4. Kiểm tra TLS rating (SSL Labs / `openssl s_client`) cho domain DuckDNS + Let's Encrypt.
5. Quét Docker image sau khi build bằng `trivy image` để đảm bảo 0 OS/app CVE nghiêm trọng.
6. Kiểm tra PostgreSQL `pg_hba.conf` và `max_connections` bên trong container.
