# MY MUSIC — DETAILED SECURITY FINDINGS

**Ngày lập:** 2026-12-02  
**Quy ước trạng thái:** `CONFIRMED` (có bằng chứng trực tiếp trong source code/config/audit), `POTENTIAL` (có dấu hiệu chưa chứng minh đầy đủ), `NOT VERIFIED` (chưa đủ điều kiện môi trường live), `NOT APPLICABLE`.  
**Thang điểm:** CVSS v4.0 (ước lượng dựa trên bối cảnh triển khai Production qua Internet).

---

## Tổng hợp nhanh (Before → After Security Remediation)

| Finding | Severity | Trạng thái trước | Trạng thái sau Remediation | Kết quả kiểm thử |
|---|---|---|---|---|
| `FIND-001` | HIGH | `CONFIRMED` | **FIXED** (RFC 6238 TOTP MFA, AES-256-GCM secret, 8 hashed single-use recovery codes, `mfa_pending` enforcement, CLI `reset-mfa.ts`) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-002` | HIGH | `CONFIRMED` | **FIXED (Runtime)** (`zod@4.6.7`, `vitest@5.1.2` → 0 runtime CVE & 0 dev Critical; tách `migrator` target dùng binary Prisma khóa phiên bản, bỏ `npx` runtime; còn 2 advisory CLI-only `@prisma/config` do giữ Prisma v6) | **PASS** (`npm audit`, `npm run build`, `39/39`) |
| `FIND-003` | HIGH | `CONFIRMED` | **FIXED** (`validateDataUriImage` + `validateImageBuffer` magic bytes, MIME match, max 256KB, pixel bomb guard <= 4096x4096, chặn SVG/external URL) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-004` | HIGH | `CONFIRMED` | **FIXED** (Quota 20 active links & max TTL 30d / default 7d cho `MEMBER`; `ADMIN` xem `scope=all` và thu hồi mọi link) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-005` | HIGH | `CONFIRMED` | **FIXED** (`seed.ts` chặn `NODE_ENV=production`; password policy 8+ MEMBER / 12+ ADMIN + block weak list; `POST /api/auth/change-password` thu hồi session khác) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-006` | MEDIUM | `CONFIRMED` | **FIXED** (Dummy Argon2id hash khi `!user`; verify password trước khi check `DISABLED`; trả `401` thống nhất) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-007` | MEDIUM | `CONFIRMED` | **FIXED** (Migration backfill `token_hash` SHA-256 + `token_prefix`, xóa cột plaintext `token`; Caddy `format filter` redact URI token) | **PASS** (`phase9.remediation.test.ts`, `Caddyfile`) |
| `FIND-008` | MEDIUM | `CONFIRMED` | **FIXED** (Idle timeout 4h ADMIN / 24h MEMBER, session rotation khi re-login, cap 5 concurrent sessions, revoke khi `updateRole`, `POST /api/auth/logout-all`) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-009` | MEDIUM | `CONFIRMED` | **FIXED** (`validateParams` UUID trên toàn bộ Phase 5 routers, Zod cho upload overrides, xử lý `P2023`/`P2000` → `400`) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-010` | MEDIUM | `CONFIRMED` | **FIXED** (`timingSafeEqualHex` validate hex + so sánh byte length sau khi tạo Buffer, không ném `RangeError`) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-011` | MEDIUM | `CONFIRMED` | **FIXED** (Check ownership trước `coverUploadMiddleware`, check size cover trước `readFile` + `finally` cleanup, `acquireStreamSlot` max 6/IP, temp file sweeper) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-012` | MEDIUM | `CONFIRMED` | **FIXED (IaC/Scripts)** (`deploy/postgres-init/01-create-app-role.sh` tạo role DML-only `mymusic_app`; `backup.sh`/`restore.sh` mã hóa AES-256-CBC PBKDF2 600k iterations; live VM `NOT VERIFIED`) | **PASS (IaC) / NOT VERIFIED (OCI)** |
| `FIND-013` | MEDIUM | `CONFIRMED` | **FIXED (IaC)** (Pin `postgres:17.4-alpine`, `node:22.14-alpine`, `caddy:2.9.1-alpine`; non-root Caddy uid 1000; `read_only`, `cap_drop: [ALL]`, `pids_limit`, `mem_limit`, `cpus`) | **PASS (IaC) / NOT VERIFIED (OCI)** |
| `FIND-014` | MEDIUM | `CONFIRMED` | **FIXED** (Per-account soft lockout 10 failures / 15m cooldown kèm dummy Argon2id tránh enumeration) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-015` | LOW | `CONFIRMED` | **FIXED** (`scripts/duckdns-update.sh` dùng `curl -K -` qua stdin) | **PASS (Code Review)** |
| `FIND-016` | LOW | `CONFIRMED` | **FIXED** (`share.controller.ts` đổi `Cache-Control` cover công khai sang `private, no-store`) | **PASS (Code Review)** |
| `FIND-017` | LOW | `CONFIRMED` | **FIXED** (`recordPlay` cooldown 60s theo `(userId, songId)`; `deleteUser` dọn file vật lý không còn tham chiếu) | **PASS** (`phase9.remediation.test.ts`) |
| `FIND-018` | LOW | `CONFIRMED` | **FIXED** (`CORP: same-origin` ở prod; Caddy `max_size 512MB` chỉ cho upload & `4MB` cho `/api/*`; HSTS chỉ trên `@https_only`) | **PASS (Code Review)** |
| `FIND-019` | LOW | `CONFIRMED` | **FIXED** (Xóa gợi ý `admin, user, user2` khỏi `LoginPage.tsx`; bổ sung `securityLog.ts` audit events) | **PASS (Code/Build Review)** |
| `FIND-020` | INFO | `CONFIRMED` | **ACCEPTED / RECOMMENDATION** (`style-src 'unsafe-inline'` phục vụ Tailwind CSS var; `__Host-` cookie khuyến nghị khi có domain HTTPS) | **RECOMMENDATION** |
| `FIND-021` | INFO | `CONFIRMED` | **ACCEPTED / RECOMMENDATION** (`sharedBy` displayName phục vụ UX; `video/mp4` → `M4A` đã qua `music-metadata`) | **RECOMMENDATION** |
| `FIND-022` | INFO | `CONFIRMED` | **ACCEPTED / ARCHITECTURE** (In-memory rate limiter phù hợp 1 VM 0 USD; chuyển Redis khi scale ngang) | **RECOMMENDATION** |

*(Lịch sử chi tiết từng phát hiện gốc bên dưới được giữ nguyên để đối chiếu.)*

---

## HIGH SEVERITY FINDINGS

### FIND-001 — Thiếu xác thực đa yếu tố (MFA) cho tài khoản ADMIN
- **Mức độ:** `HIGH` | **CVSS v4.0:** `7.1` (`AV:N/AC:L/AT:P/PR:N/UI:N/VC:H/VI:H/VA:L/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/prisma/schema.prisma` (lines 32–60, model `User` không có trường TOTP secret / MFA enabled / recovery codes)
  - `server/src/services/auth.service.ts` (lines 19–67, `login()` cấp session ngay sau xác thực mật khẩu đơn yếu tố)
  - `server/src/routes/auth.routes.ts` (lines 10–12, không có endpoint MFA enrollment/verify)
- **Endpoint bị ảnh hưởng:** `POST /api/auth/login`, toàn bộ nhóm `/api/users/*`, `POST /api/songs/upload*`, `DELETE /api/songs/:id?permanent=true`
- **Nguyên nhân:** Hệ thống chỉ sử dụng xác thực 1 yếu tố (username/email + password) cho cả `MEMBER` và `ADMIN`, chưa triển khai TOTP (RFC 6238) hay WebAuthn/Passkey và recovery codes.
- **Điều kiện khai thác:** Kẻ tấn công thu được mật khẩu của tài khoản `ADMIN` (phishing, credential stuffing, lộ máy trạm).
- **Ảnh hưởng thực tế:** Toàn quyền quản trị hệ thống: tạo/xóa/khóa tài khoản, nâng quyền `ADMIN`, xóa vĩnh viễn toàn bộ file nhạc vật lý, tải nội dung trái phép.
- **Bằng chứng:** Model `User` trong `server/prisma/schema.prisma:32-60` và `authService.login()` trong `server/src/services/auth.service.ts:39-66` không có bước xác minh yếu tố thứ hai.
- **Phương án khắc phục:** Triển khai TOTP MFA (RFC 6238) bắt buộc cho `ADMIN` (mã hóa TOTP secret bằng AES-256-GCM trước khi lưu DB, 8–10 single-use Argon2id/SHA-256 recovery codes, rate-limit OTP 5 lần/15 phút, dùng phiên tạm `mfa_pending` để chặn bypass qua các API khác).
- **Test case xác minh:** `SEC-001`, `SEC-014` + bổ sung test MFA enrollment/verify/bypass khi triển khai.

---

### FIND-002 — Lỗ hổng Dependency Runtime (`zod <4.6.6`) & Rủi ro Supply-Chain `npx prisma` lúc khởi động Container
- **Mức độ:** `HIGH` | **CVSS v4.0:** `7.5` (`AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:H/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/package.json` (line 29: `"zod": "^3.24.2"`, line 39: `"prisma": "^6.6.0"` trong `devDependencies`, line 43: `"vitest": "^3.1.1"`)
  - `server/Dockerfile` (lines 23, 40: `npm ci --omit=dev` không cài `prisma` CLI vào `runner`)
  - `server/docker-entrypoint.sh` (line 5: `npx prisma migrate deploy`)
- **Endpoint bị ảnh hưởng:** Toàn bộ API sử dụng `validateBody` / `validateQuery` / `zod` parsing; quá trình khởi động container `mymusic-backend`.
- **Nguyên nhân:**
  1. `npm audit` trong `server/` phát hiện 8 lỗ hổng (1 moderate, 5 high, 2 critical). Trong đó `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`, High) nằm trong `dependencies` production (nguy cơ cạn kiệt bộ nhớ khi validate collection lớn).
  2. `tinypool <=2.1.1` (2 Critical RCE via Prototype Pollution: `GHSA-5gmw-xhrv-c9v3`, `GHSA-85c8-ppgw-ccpr`) và `@vitest/mocker` (Moderate) thuộc `devDependencies` (`vitest`), cùng `deepmerge-ts` / `effect` (High, qua `prisma`) không chạy trong runtime nhưng ảnh hưởng môi trường CI/dev.
  3. `docker-entrypoint.sh:5` chạy `npx prisma migrate deploy` trong container production trong khi `prisma` nằm ở `devDependencies` (đã bị loại bởi `--omit=dev`). Khi khởi động container, `npx` sẽ tìm cách tải `prisma` từ npm registry trên Internet (rủi ro supply-chain runtime, tốn quyền ghi cache, hoặc crash khi không có mạng).
- **Điều kiện khai thác:** Gửi payload JSON chứa mảng/collection lớn có ràng buộc tới API dùng Zod, hoặc tấn công mạng/registry khi container boot.
- **Ảnh hưởng thực tế:** Denial of Service (OOM crash) trên Backend API; lỗi khởi động container Production hoặc chạy mã tải động không kiểm soát.
- **Bằng chứng:** Kết quả `npm audit` trên `d:\Music_player\server` ngày 2026-12-02 (8 vulnerabilities; `client/` có 0 vulnerabilities); `server/Dockerfile:23` + `server/docker-entrypoint.sh:5`.
- **Phương án khắc phục:** Nâng cấp `zod` lên bản đã vá (`>=4.6.6` hoặc bản vá tương thích), cập nhật `vitest`/`prisma` trong `devDependencies`; cài cố định phiên bản `prisma` trong stage migration tách biệt hoặc chạy migration bằng bản đã lock trong image (tuyệt đối không để `npx` tải package từ Internet lúc runtime).
- **Test case xác minh:** `SEC-033`, `SEC-035`.

---

### FIND-003 — Trường `avatar` và `coverPath` chấp nhận chuỗi bất kỳ tới 2MB không kiểm tra Scheme/MIME
- **Mức độ:** `HIGH` | **CVSS v4.0:** `7.1` (`AV:N/AC:L/AT:N/PR:L/UI:R/VC:L/VI:L/VA:L/SC:L/SI:L/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/src/validators/user.validator.ts` (line 18: `avatar: z.string().max(2_000_000).nullable().optional()`)
  - `server/src/validators/album.validator.ts` (lines 6, 13: `coverPath: z.string().max(2_000_000).nullable().optional()`)
  - `server/src/validators/song.validator.ts` (lines 12, 21: `coverPath: z.string().max(2_000_000).nullable().optional()`)
  - `server/src/validators/playlist.validator.ts` (lines 14, 22: `coverPath: z.string().max(2_000_000).nullable().optional()`)
  - `server/src/services/share.service.ts` (lines 60–62, 334: trả thẳng `song.coverPath` và `playlist.coverPath` cho Guest mà không lọc tiền tố `data:image/`)
- **Endpoint bị ảnh hưởng:** `PATCH /api/users/me`, `POST/PATCH /api/albums`, `POST/PATCH /api/songs`, `POST/PATCH /api/playlists`, `GET /api/shares/:token`.
- **Nguyên nhân:** Các validator chỉ giới hạn độ dài chuỗi (`2_000_000` ký tự) mà không xác thực định dạng URI/MIME. Người dùng có thể lưu `data:image/svg+xml;base64,...` (chứa `<script>` hoặc event handler nếu bị mở trong tab mới), URL ngoài (rò IP/tracking pixel khi vượt CSP hoặc qua Guest view), hoặc rác 2MB vào cột PostgreSQL.
- **Điều kiện khai thác:** Bất kỳ tài khoản `MEMBER` nào gửi request `PATCH /api/users/me` hoặc `POST /api/playlists` kèm payload `coverPath`/`avatar` chứa `data:image/svg+xml` hoặc chuỗi 2MB, sau đó chia sẻ playlist cho Guest.
- **Ảnh hưởng thực tế:** Nguy cơ Stored XSS nếu ảnh `data:image/svg+xml` bị mở trực tiếp ở ngữ cảnh top-level; làm phình nhanh dung lượng PostgreSQL và payload JSON (mỗi playlist/album mang theo 2MB text); rò rỉ dữ liệu ngoài ý muốn.
- **Bằng chứng:** `user.validator.ts:18`, `album.validator.ts:6`, `playlist.validator.ts:14`, `share.service.ts:62,334`.
- **Phương án khắc phục:** Loại bỏ hoàn toàn việc lưu ảnh base64 2MB trong cột text DB; chuyển sang upload file qua endpoint riêng có `validateImageBuffer()` (chỉ JPEG/PNG/WebP theo magic bytes, lưu trong `storage/covers/`). Nếu tạm giữ data-URI, bắt buộc regex chỉ cho phép `^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$` và giới hạn kích thước <= 256KB.
- **Test case xác minh:** `SEC-016`, `SEC-017`, `SEC-027`.

---

### FIND-004 — Mọi `MEMBER` có thể tạo không giới hạn Share Link công khai không hết hạn cho bất kỳ bài hát nào trong thư viện chung
- **Mức độ:** `HIGH` | **CVSS v4.0:** `7.1` (`AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:N/VA:L/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/src/services/share.service.ts` (lines 133–149: `create()` cho `targetType === 'SONG'` chỉ kiểm tra bài hát tồn tại và `!isDeleted`, không kiểm tra quyền sở hữu/chính sách chia sẻ, không giới hạn số lượng link mỗi user, cho phép `expiresAt = null` vĩnh viễn).
- **Endpoint bị ảnh hưởng:** `POST /api/shares`, `GET /api/shares/:token`, `GET /api/shares/:token/stream/:songId`.
- **Nguyên nhân:** Khi chuyển sang mô hình kho nhạc chung (Shared Library), quyền đọc/nghe bài hát được mở cho mọi `MEMBER`, nhưng `shareService.create()` cũng cho phép bất kỳ `MEMBER` nào xuất bản công khai ra Internet bất kỳ bài hát nào thuộc sở hữu của `ADMIN` mà không có giới hạn số lượng, thời hạn tối đa, hay quyền thu hồi từ `ADMIN`.
- **Điều kiện khai thác:** Một tài khoản `MEMBER` bị xâm nhập hoặc lạm dụng gọi `POST /api/shares` hàng loạt cho tất cả bài hát trong kho nhạc chung với `expiresAt: null`.
- **Ảnh hưởng thực tế:** Toàn bộ thư viện nhạc riêng tư (bao gồm các file FLAC dung lượng lớn) bị công khai ra Internet không cần đăng nhập; `ADMIN` không có endpoint để xem/thu hồi toàn bộ share link của người dùng khác; băng thông máy chủ bị khai thác công khai.
- **Bằng chứng:** `server/src/services/share.service.ts:133-149, 248-255` (`revoke()` chỉ cho `existing.ownerId === actor.id`, kể cả `ADMIN` cũng không thu hồi được link do `MEMBER` tạo!).
- **Phương án khắc phục:**
  1. Cho phép `ADMIN` xem và thu hồi bất kỳ `ShareLink` nào trong hệ thống.
  2. Áp dụng giới hạn số lượng share link đang hoạt động mỗi user (VD: tối đa 20 link) và thời hạn mặc định/tối đa (VD: tối đa 30 ngày) đối với `MEMBER`.
  3. Cân nhắc chỉ cho phép chủ sở hữu bài hát hoặc `ADMIN` chia sẻ bài hát công khai (hoặc thêm cờ cấu hình `allowMemberSharing`).
- **Test case xác minh:** `SEC-023`, `SEC-024`, `SEC-025`.

---

### FIND-005 — `prisma/seed.ts` thiếu chặn môi trường Production & mật khẩu mặc định yếu; chính sách mật khẩu chưa đạt ASVS 5.0.0
- **Mức độ:** `HIGH` | **CVSS v4.0:** `7.2` (`AV:N/AC:L/AT:P/PR:N/UI:N/VC:H/VI:H/VA:L/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/prisma/seed.ts` (lines 16–22: hardcode `'admin123'` và `'user123'`, không kiểm tra `process.env.NODE_ENV === 'production'`)
  - `server/src/validators/user.validator.ts` (line 32: `password: z.string().min(6, ...).max(200)`)
  - `server/src/routes/auth.routes.ts` & `user.routes.ts` (không có endpoint tự đổi mật khẩu cho user đã đăng nhập)
- **Endpoint bị ảnh hưởng:** `POST /api/users`, `POST /api/auth/login`, CLI `npm run db:seed`.
- **Nguyên nhân:**
  1. Nếu quản trị viên chạy nhầm `npm run db:seed` trên Production, 3 tài khoản mặc định (`admin/admin123`, `user/user123`, `user2/user123`) sẽ được tạo ra với mật khẩu công khai trong Git repo.
  2. `adminCreateUserSchema` chỉ yêu cầu mật khẩu tối thiểu **6 ký tự** (OWASP ASVS 5.0.0 V6.2.1 yêu cầu tối thiểu 8 ký tự, khuyến nghị 12+ cho tài khoản đặc quyền và kiểm tra danh sách mật khẩu bị lộ/phổ biến).
  3. Người dùng không có API tự đổi mật khẩu (`POST /api/auth/change-password`) nên buộc phải dùng mật khẩu do Admin cấp ban đầu hoặc nhờ Admin can thiệp CLI.
- **Điều kiện khai thác:** Chạy `db:seed` trên Production hoặc Admin tạo tài khoản với mật khẩu yếu 6 ký tự.
- **Ảnh hưởng thực tế:** Chiếm đoạt tài khoản `ADMIN` hoặc `MEMBER` trực tiếp bằng mật khẩu mặc định hoặc brute-force mật khẩu yếu.
- **Bằng chứng:** `server/prisma/seed.ts:20-21`, `server/src/validators/user.validator.ts:32`.
- **Phương án khắc phục:** Chặn tuyệt đối `seed.ts` khi `NODE_ENV === 'production'` (exit 1); nâng yêu cầu mật khẩu lên tối thiểu 8 ký tự (12 ký tự với `ADMIN`), bổ sung danh sách mật khẩu bị cấm phổ biến; bổ sung endpoint `POST /api/auth/change-password` (yêu cầu mật khẩu hiện tại + CSRF + rate limit + thu hồi toàn bộ session khác).
- **Test case xác minh:** `SEC-014`, `SEC-032`.

---

## MEDIUM SEVERITY FINDINGS

### FIND-006 — Account Enumeration qua mã lỗi tài khoản `DISABLED` (`403` vs `401`) và Timing Side-Channel Argon2id
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `5.3` (`AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:** `server/src/services/auth.service.ts` (lines 29–43)
- **Endpoint bị ảnh hưởng:** `POST /api/auth/login`
- **Nguyên nhân:**
  1. Nếu user không tồn tại (`line 29`), hàm ném ngay `401` mà không chạy `verifyPassword()` → thời gian phản hồi ~5ms so với ~177ms (Argon2id) khi user tồn tại.
  2. Nếu user bị vô hiệu hóa (`user.status !== UserStatus.ACTIVE`, `lines 34–37`), hệ thống kiểm tra trạng thái **trước** khi kiểm tra mật khẩu và trả `403 Forbidden` (`"Tài khoản này đã bị vô hiệu hóa."`) thay vì thông báo lỗi chung `401`.
- **Điều kiện khai thác:** Gửi request `POST /api/auth/login` với mật khẩu bất kỳ để đo thời gian phản hồi và mã trạng thái HTTP.
- **Ảnh hưởng thực tế:** Kẻ tấn công chưa xác thực có thể dò ra chính xác username/email hợp lệ và trạng thái khóa của tài khoản.
- **Bằng chứng:** `server/src/services/auth.service.ts:29-43`.
- **Phương án khắc phục:** Luôn chạy `verifyPassword()` với một dummy Argon2id hash cố định khi `!user`; chỉ kiểm tra `user.status` **sau khi** xác thực mật khẩu thành công (hoặc trả cùng thông báo lỗi chung `401`).
- **Test case xác minh:** `SEC-015`.

---

### FIND-007 — `ShareLink.token` lưu dạng Plaintext trong PostgreSQL và bị ghi vào Caddy Access Logs
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `5.3` (`AV:L/AC:L/AT:N/PR:L/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/prisma/schema.prisma` (line 206: `token String @unique @db.VarChar(64)`)
  - `server/src/services/share.service.ts` (lines 139–149, 178–188)
  - `deploy/Caddyfile` (lines 18–25: JSON access log ghi toàn bộ URI request `/api/shares/<token>` và `/share/<token>`)
- **Endpoint bị ảnh hưởng:** `GET /api/shares/:token`, `GET /api/shares/:token/stream/:songId`, `GET /api/shares/:token/cover/:songId`, `/share/:token`.
- **Nguyên nhân:** Khác với `Session.tokenHash` (được băm SHA-256), `ShareLink.token` lưu trực tiếp dạng plaintext trong bảng `share_links` và xuất hiện trong đường dẫn URL nên bị Caddy ghi nguyên văn vào `/data/logs/access.log`.
- **Điều kiện khai thác:** Truy cập được file backup DB (chưa mã hóa), log Caddy `/data/logs/access.log`, hoặc quyền đọc DB.
- **Ảnh hưởng thực tế:** Toàn bộ các liên kết chia sẻ đang hoạt động bị lộ hàng loạt.
- **Bằng chứng:** `schema.prisma:206`, `deploy/Caddyfile:18-25`.
- **Phương án khắc phục:** Cấu hình Caddy `log_skip` hoặc `format filter` để che (`redact`) segment token trên path `/api/shares/*` và `/share/*`; cân nhắc lưu `tokenHash` (SHA-256) + chỉ hiển thị token đầy đủ một lần lúc tạo (kèm `tokenPrefix` 8 ký tự để hiển thị trong danh sách quản lý).
- **Test case xác minh:** `SEC-023`, `SEC-032`, `SEC-034`.

---

### FIND-008 — Thiếu Session Idle Timeout, Session Rotation khi Re-login, Giới hạn phiên đồng thời & Thu hồi phiên khi hạ quyền
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `5.3` (`AV:N/AC:H/AT:N/PR:L/UI:N/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/prisma/schema.prisma` (lines 122–137: model `Session` không có `lastActiveAt`)
  - `server/src/middleware/auth.ts` (lines 53–95: chỉ kiểm tra `expiresAt`, không có idle timeout)
  - `server/src/services/auth.service.ts` (lines 45–60: không xóa phiên cũ nếu client gửi kèm cookie phiên trước khi login lại)
  - `server/src/services/user.service.ts` (lines 124–136: `updateRole()` không thu hồi session hiện tại của user bị hạ quyền)
- **Endpoint bị ảnh hưởng:** `POST /api/auth/login`, `PATCH /api/users/:id/role`, toàn bộ endpoint có `requireAuth`.
- **Nguyên nhân:** Phiên đăng nhập tồn tại cố định 168 giờ (7 ngày) bất kể người dùng không hoạt động; không có giới hạn số phiên đồng thời trên mỗi tài khoản; không có API `POST /api/auth/logout-all` để thu hồi toàn bộ phiên của `ADMIN` khi nghi ngờ lộ phiên; khi đăng nhập lại trong trình duyệt đã có cookie cũ, bản ghi phiên cũ vẫn tồn tại trong bảng `sessions`.
- **Điều kiện khai thác:** Thiết bị bị bỏ quên không khóa màn hình hoặc cookie phiên cũ bị đánh cắp trước khi người dùng đăng nhập lại.
- **Ảnh hưởng thực tế:** Kéo dài cửa sổ thời gian khai thác session hijacking; tăng nguy cơ tích tụ session mồ côi.
- **Bằng chứng:** `schema.prisma:122-137`, `auth.ts:53-95`, `auth.service.ts:45-60`, `user.service.ts:124-136`.
- **Phương án khắc phục:** Thêm `lastActiveAt` với idle timeout (VD: 12–24h cho `MEMBER`, 2–4h cho `ADMIN`); hủy cookie phiên cũ nếu tồn tại khi gọi `/api/auth/login`; giới hạn tối đa N phiên đồng thời/user; thu hồi toàn bộ session khi `updateRole()` thay đổi vai trò; bổ sung endpoint `POST /api/auth/logout-all` và `POST /api/users/:id/revoke-sessions` (Admin).
- **Test case xác minh:** `SEC-011`, `SEC-012`, `SEC-013`.

---

### FIND-009 — Thiếu xác thực UUID trên Route Params (Phase 5) & Upload Overrides gây lỗi 500 chưa xử lý (`P2023`/`P2000`)
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `5.3` (`AV:N/AC:L/AT:N/PR:L/UI:N/VC:N/VI:N/VA:L/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/src/routes/playlist.routes.ts` (lines 11–17)
  - `server/src/routes/favorite.routes.ts` (lines 10–11)
  - `server/src/routes/history.routes.ts` (line 12)
  - `server/src/routes/share.routes.ts` (lines 11–12, 16–17)
  - `server/src/controllers/song.controller.ts` (lines 63–70, `override.title`/`artist`/`albumId` không qua Zod)
  - `server/src/middleware/errorHandler.ts` (lines 32–43: chỉ bắt `P2002`, `P2003`, `P2025`, không bắt `P2023` hay `P2000`)
- **Endpoint bị ảnh hưởng:** 12 endpoints thuộc `/api/playlists/*`, `/api/favorites/*`, `/api/history/:id`, `/api/shares/*`, và `POST /api/songs/upload`.
- **Nguyên nhân:** Khác với `user.routes.ts`, `album.routes.ts` và `song.routes.ts` (có `validateParams(uuidParamSchema)`), toàn bộ các route Phase 5 truyền trực tiếp `req.params.id` / `req.params.songId` vào Prisma query trên cột `@db.Uuid`. Khi truyền chuỗi không phải UUID, PostgreSQL/Prisma ném lỗi `P2023` rơi vào nhánh `500 INTERNAL_SERVER_ERROR` và ghi rác log lỗi.
- **Điều kiện khai thác:** Gửi `GET /api/playlists/not-a-uuid` hoặc `GET /api/shares/<token>/stream/invalid-id`.
- **Ảnh hưởng thực tế:** Gây lỗi 500 tràn ngập log, sai ngữ nghĩa HTTP (đáng lẽ `400 Bad Request`), và cho phép làm nhiễu hệ thống giám sát lỗi.
- **Bằng chứng:** `playlist.routes.ts:11-17`, `share.routes.ts:11-17`, `errorHandler.ts:32-43`.
- **Phương án khắc phục:** Gắn `validateParams` với `z.string().uuid()` cho toàn bộ `:id` và `:songId` trên mọi router; validate `override` trong `uploadSingle`/`uploadBatch` bằng Zod; bổ sung xử lý `P2023`/`P2000` trả `400 Bad Request` trong `errorHandler.ts`.
- **Test case xác minh:** `SEC-019`, `SEC-026`.

---

### FIND-010 — Lỗi `timingSafeEqualHex` gây `RangeError` (HTTP 500) khi header `X-CSRF-Token` chứa ký tự UTF-8 đa byte
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `5.3` (`AV:N/AC:L/AT:N/PR:L/UI:N/VC:N/VI:N/VA:L/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:** `server/src/utils/crypto.ts` (lines 29–34)
- **Endpoint bị ảnh hưởng:** Toàn bộ endpoint có middleware `requireCsrf`.
- **Nguyên nhân:** Hàm kiểm tra độ dài chuỗi ký tự UTF-16 (`if (a.length !== b.length) return false;`) trước khi chuyển sang `Buffer.from(..., 'utf8')` và gọi `crypto.timingSafeEqual(bufA, bufB)`. Nếu `a` dài đúng 48 ký tự nhưng có ký tự đa byte UTF-8, `bufA.length !== bufB.length` làm `crypto.timingSafeEqual` ném `RangeError` → HTTP `500` thay vì `403`.
- **Điều kiện khai thác:** Gửi request có header `X-CSRF-Token` dài 48 ký tự gồm ký tự UTF-8 đa byte.
- **Ảnh hưởng thực tế:** Lỗi 500 ngoài dự kiến trên lớp bảo vệ CSRF, làm nhiễu log giám sát.
- **Bằng chứng:** `server/src/utils/crypto.ts:29-34`.
- **Phương án khắc phục:** So sánh `if (bufA.length !== bufB.length) return false;` sau khi tạo Buffer (hoặc kiểm tra regex hex `/^[0-9a-f]+$/i` trước).
- **Test case xác minh:** `SEC-010`.

---

### FIND-011 — Nguy cơ cạn kiệt tài nguyên (RAM/Disk/Bandwidth DoS) trong Upload & Streaming
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `6.5` (`AV:N/AC:L/AT:N/PR:L/UI:N/VC:N/VI:N/VA:H/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/src/controllers/song.controller.ts` (lines 49–61: `cover` đi qua `audioUploadMiddleware` giới hạn 100MB rồi `readFile` toàn bộ vào RAM; nếu thiếu `file` thì file `cover` tạm trong `storage/temp/` không được xóa)
  - `server/src/routes/song.routes.ts` (lines 85–92: `coverUploadMiddleware` dùng `multer.memoryStorage()` 5MB chạy **trước** khi kiểm tra ownership)
  - `server/src/controllers/song.controller.ts` (lines 139–203) & `server/src/controllers/share.controller.ts` (lines 56–117): không giới hạn số kết nối stream mở đồng thời mỗi IP/user, không giới hạn kích thước tối đa mỗi range chunk
  - `server/src/services/upload.service.ts`: không có quota dung lượng tổng/theo user, không có tiến trình dọn dẹp file `storage/temp/` mồ côi khi crash/ngắt kết nối
- **Endpoint bị ảnh hưởng:** `POST /api/songs/upload`, `POST /api/songs/:id/cover`, `GET /api/songs/:id/stream`, `GET /api/shares/:token/stream/:songId`.
- **Nguyên nhân:** Thiếu kiểm soát thứ tự middleware (authorization trước buffer), thiếu giới hạn đồng thời cho kết nối stream dài, thiếu dọn rác `temp/`.
- **Điều kiện khai thác:**
  - Guest có 1 share link hợp lệ mở hàng chục kết nối stream đồng thời tới file FLAC 55MB mà không gửi `Range` header.
  - `MEMBER` gửi lặp lại request 5MB tới `POST /api/songs/:id/cover` của bài hát không thuộc quyền sở hữu để chiếm RAM trước khi bị `403`.
- **Ảnh hưởng thực tế:** Suy giảm hiệu năng hoặc OOM/cạn băng thông trên VM Always Free.
- **Bằng chứng:** `song.controller.ts:49-61, 139-203`, `song.routes.ts:85-92`, `share.controller.ts:56-117`.
- **Phương án khắc phục:** Kiểm tra ownership trước `coverUploadMiddleware`; kiểm tra kích thước `coverFile` <= `MAX_COVER_SIZE_MB` trước khi `readFile` và luôn dọn `coverFile.path` trong `finally`; thêm giới hạn kết nối stream đồng thời mỗi IP (VD: 4–6 luồng) và cân nhắc cap kích thước chunk mở (VD: 4–8MB cho open-ended range); thêm cron/startup cleanup xóa file `storage/temp/*.tmp` cũ hơn 1 giờ và kiểm tra dung lượng đĩa trống trước upload.
- **Test case xác minh:** `SEC-018`, `SEC-022`, `SEC-035`.

---

### FIND-012 — Backend kết nối PostgreSQL bằng Superuser & Backup chưa mã hóa At-Rest
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `5.5` (`AV:L/AC:L/AT:P/PR:L/UI:N/VC:H/VI:H/VA:L/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `docker-compose.yml` (lines 24–26, 56: `backend` dùng trực tiếp `POSTGRES_USER` — là superuser của cluster PostgreSQL)
  - `scripts/backup.sh` (lines 40–69: `pg_dump -Fc` và `tar -czf` lưu file không mã hóa tại `/srv/mymusic/backups`)
- **Endpoint bị ảnh hưởng:** Tầng Database & Backup Infrastructure.
- **Nguyên nhân:** Không tách biệt tài khoản PostgreSQL `superuser`/`migrator` và tài khoản runtime ứng dụng (chỉ cần `SELECT/INSERT/UPDATE/DELETE`). File backup chứa toàn bộ bảng `users`, `sessions`, `share_links` (có token plaintext) chưa được mã hóa bằng `age`/`gpg` và chưa cấu hình sao lưu mã hóa off-site.
- **Điều kiện khai thác:** Kẻ tấn công chiếm được container `mymusic-backend` hoặc quyền đọc volume backup.
- **Ảnh hưởng thực tế:** Từ container Backend có thể thực thi lệnh cấp superuser trong PostgreSQL (`COPY ... TO PROGRAM`, thay đổi schema/extension); lộ file backup dẫn tới lộ toàn bộ dữ liệu người dùng và share token.
- **Bằng chứng:** `docker-compose.yml:24,56`, `scripts/backup.sh:43-68`.
- **Phương án khắc phục:** Tạo role PostgreSQL riêng ít quyền nhất (`mymusic_app` chỉ có `CONNECT`, `USAGE`, `SELECT/INSERT/UPDATE/DELETE`) cho runtime Backend và role riêng cho migration; mã hóa file backup ngay sau khi dump (`age` hoặc `gpg --symmetric`/public-key) trước khi lưu và đồng bộ lên OCI Object Storage (Always Free 20GB).
- **Test case xác minh:** `SEC-030`, `SEC-034`.

---

### FIND-013 — Thiếu Hardening cho Docker Containers (Unpinned Images, Caddy Root, Writable RootFS, Thiếu Resource Limits)
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `5.1` (`AV:L/AC:H/AT:P/PR:L/UI:N/VC:L/VI:L/VA:L/SC:L/SI:L/SA:L`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `docker-compose.yml` (line 19: `postgres:17-alpine`, thiếu `read_only`, `cap_drop`, `mem_limit`/`deploy.resources`, `pids_limit`)
  - `server/Dockerfile` (lines 6, 18, 25: `node:22-alpine` chưa pin phiên bản cụ thể/digest)
  - `client/Dockerfile` (lines 7, 22: `node:22-alpine`, `caddy:2-alpine` chưa pin, Caddy chạy dưới quyền `root`)
- **Endpoint bị ảnh hưởng:** Toàn bộ Docker stack (`mymusic-postgres`, `mymusic-backend`, `mymusic-caddy`).
- **Nguyên nhân:** Các container mới bật `no-new-privileges:true` và non-root cho Backend (`uid 1001`), nhưng chưa khóa root filesystem (`read_only: true` + `tmpfs: /tmp`), chưa gỡ Linux capabilities (`cap_drop: [ALL]`), chưa giới hạn RAM/CPU/PIDs, chưa pin SHA256 digest cho base image, và `mymusic-caddy` chạy `root`.
- **Điều kiện khai thác:** Lỗ hổng RCE trong reverse proxy/runtime hoặc fork-bomb/memory leak trong container.
- **Ảnh hưởng thực tế:** Tăng bán kính ảnh hưởng (blast radius) nếu một container bị xâm nhập; build không tái lập (non-reproducible) khi upstream thay đổi tag `:alpine`.
- **Bằng chứng:** `docker-compose.yml:18-113`, `server/Dockerfile:6-48`, `client/Dockerfile:7-29`.
- **Phương án khắc phục:** Pin base image tới tag minor/patch + SHA256 digest; thêm `cap_drop: [ALL]` (chỉ `cap_add: [NET_BIND_SERVICE]` cho Caddy nếu cần), `read_only: true` + `tmpfs` cho `/tmp`, `pids_limit`, giới hạn `mem_limit`/`cpus`; chuyển Caddy sang non-root user.
- **Test case xác minh:** `SEC-031`.

---

### FIND-014 — Rate Limiting đăng nhập chỉ theo IP, thiếu cơ chế giới hạn/chậm dần theo tài khoản (Per-Account Lockout)
- **Mức độ:** `MEDIUM` | **CVSS v4.0:** `5.3` (`AV:N/AC:L/AT:P/PR:N/UI:N/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N`) | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:** `server/src/middleware/rateLimit.ts` (lines 4–16: `loginRateLimiter` giới hạn 15 lần / 15 phút theo IP)
- **Endpoint bị ảnh hưởng:** `POST /api/auth/login`
- **Nguyên nhân:** Chỉ giới hạn theo địa chỉ IP (`req.ip`) giúp chống brute-force từ 1 IP nhưng không chống được tấn công password spraying / distributed brute-force từ nhiều IP nhắm vào tài khoản `admin`.
- **Điều kiện khai thác:** Kẻ tấn công sử dụng nhiều IP proxy gửi các yêu cầu đăng nhập liên tiếp vào cùng 1 tài khoản `admin`.
- **Ảnh hưởng thực tế:** Cho phép thử mật khẩu vượt ngưỡng 15 lần/15 phút trên cùng một tài khoản.
- **Bằng chứng:** `server/src/middleware/rateLimit.ts:4-16`.
- **Phương án khắc phục:** Bổ sung bộ đếm đăng nhập thất bại theo `username` (progressive delay / soft lockout 15 phút sau 10 lần sai liên tiếp, kết hợp không làm lộ account enumeration).
- **Test case xác minh:** `SEC-014`.

---

## LOW SEVERITY FINDINGS

### FIND-015 — `scripts/duckdns-update.sh` truyền `DUCKDNS_TOKEN` qua tham số dòng lệnh `curl`
- **Mức độ:** `LOW` | **CVSS v4.0:** `3.3` | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:** `scripts/duckdns-update.sh` (line 34)
- **Nguyên nhân:** URL chứa `&token=${DUCKDNS_TOKEN}` được truyền trực tiếp làm tham số của `curl`, hiển thị công khai trong `ps aux` / `/proc/<pid>/cmdline` đối với mọi người dùng local trên VM trong thời gian thực thi.
- **Phương án khắc phục:** Truyền URL qua stdin bằng `curl -fsS --max-time 15 -K - <<< "url = \"https://www.duckdns.org/update?domains=${DUCKDNS_SUBDOMAIN}&token=${DUCKDNS_TOKEN}&ip=\""` (chế độ `chmod 600` cho `.env.production`).
- **Test case xác minh:** `SEC-032`.

### FIND-016 — Public Share Cover đặt `Cache-Control: public, max-age=300`
- **Mức độ:** `LOW` | **CVSS v4.0:** `3.1` | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:** `server/src/controllers/share.controller.ts` (line 126)
- **Nguyên nhân:** Sau khi chủ sở hữu thu hồi Share Link, ảnh bìa của bài hát/playlist vẫn có thể được proxy trung gian hoặc trình duyệt phục vụ từ cache tới 5 phút.
- **Phương án khắc phục:** Đổi thành `Cache-Control: private, no-store` (đồng bộ với `streamPublic`).
- **Test case xác minh:** `SEC-024`.

### FIND-017 — Thao túng `playCount` qua `POST /api/songs/:id/play` & File mồ côi khi xóa User
- **Mức độ:** `LOW` | **CVSS v4.0:** `3.1` | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/src/services/song.service.ts` (lines 202–216: `recordPlay()` không có cooldown 60s như `historyService.record()`)
  - `server/src/services/user.service.ts` (lines 158–166) + `server/prisma/schema.prisma` (line 107: `onDelete: Cascade` xóa bản ghi `Song` mà không xóa file vật lý trong `storage/music/` và `storage/covers/`)
- **Phương án khắc phục:** Gộp hoặc áp dụng cooldown theo `(userId, songId)` cho `recordPlay()`; trong `deleteUser()` kiểm tra/dọn file vật lý không còn tham chiếu hoặc chặn xóa user đang sở hữu bài hát (yêu cầu chuyển quyền sở hữu sang `ADMIN` trước).
- **Test case xác minh:** `SEC-035`.

### FIND-018 — Cấu hình HTTP/Proxy chưa chặt: `CORP: cross-origin`, Caddy `512MB` cho toàn bộ `/api/*`, HSTS trên `:80`
- **Mức độ:** `LOW` | **CVSS v4.0:** `2.7` | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `server/src/app.ts` (line 21: `crossOriginResourcePolicy: { policy: 'cross-origin' }`)
  - `deploy/Caddyfile` (line 34: HSTS gửi kể cả khi `APP_DOMAIN=:80`; lines 57–60: `max_size 512MB` áp dụng cho mọi `/api/*` thay vì chỉ `/api/songs/upload*`)
- **Phương án khắc phục:** Dùng `same-origin` cho `CORP` ở môi trường Production (Caddy phục vụ same-origin); chỉ áp dụng `max_size 512MB` cho matcher `/api/songs/upload*` và giới hạn `4MB` cho các `/api/*` khác; chỉ gửi HSTS khi chạy HTTPS thật.
- **Test case xác minh:** `SEC-028`, `SEC-029`.

### FIND-019 — Lộ gợi ý Username mặc định trên UI Login & Thiếu Audit Logging cho các sự kiện nhạy cảm
- **Mức độ:** `LOW` | **CVSS v4.0:** `2.7` | **Trạng thái:** `CONFIRMED`
- **File path & dòng code:**
  - `client/src/pages/LoginPage.tsx` (line 94: `placeholder="Nhập username (vd: admin, user, user2)"`)
  - `server/src/services/user.service.ts`, `share.service.ts`, `song.service.ts`, `middleware/auth.ts` (chỉ có log `[SECURITY] AUTH_FAILED`, thiếu log cho tạo/xóa user, đổi role/status, xóa vĩnh viễn bài hát, tạo/thu hồi share link, lỗi CSRF)
- **Phương án khắc phục:** Đổi placeholder thành `"Nhập tên đăng nhập hoặc email"`; chuẩn hóa structured security audit logger cho mọi sự kiện quản trị & kiểm soát truy cập (không ghi mật khẩu/token).
- **Test case xác minh:** `SEC-015`, `SEC-029`.

---

## INFORMATIONAL FINDINGS

### FIND-020 — CSP `style-src 'self' 'unsafe-inline'` & Khuyến nghị Cookie Prefix `__Host-`
- **Trạng thái:** `CONFIRMED` | **File:** `server/src/app.ts:31`, `deploy/Caddyfile:39`, `server/src/middleware/auth.ts:9-10`.
- **Ghi chú:** `'unsafe-inline'` trong `style-src` hiện cần cho inline CSS variables (`--user-accent`) của React/Tailwind; rủi ro thấp hơn nhiều so với `script-src` (đã khóa `'self'`), nhưng có thể cải thiện bằng class/nonce. Khi bật `COOKIE_SECURE=true` ở Production, khuyến nghị đổi tên cookie sang `__Host-mymusic_session` để chống cookie tossing từ subdomain.

### FIND-021 — Chấp nhận `video/mp4` thành `M4A` & Hiển thị `sharedBy` (`displayName`) trên Share Link
- **Trạng thái:** `CONFIRMED` | **File:** `server/src/utils/fileValidation.ts:24`, `server/src/services/share.service.ts:292,328`.
- **Ghi chú:** `video/mp4` có thể cho phép upload file video MP4 đổi đuôi `.m4a` nếu có audio track — nên kiểm tra `parsed.format.container` và loại trừ video stream nếu không cần. Trên trang share công khai, `sharedBy` hiển thị `displayName` của chủ link (chấp nhận được về UX nhưng nên cho tùy chọn ẩn danh).

### FIND-022 — `express-rate-limit` sử dụng In-Memory Store
- **Trạng thái:** `CONFIRMED` | **File:** `server/src/middleware/rateLimit.ts`, `server/src/middleware/upload.ts`.
- **Ghi chú:** Bộ đếm rate-limit đặt lại về 0 khi container `mymusic-backend` khởi động lại và không chia sẻ giữa nhiều replica. Phù hợp với kiến trúc 1 VM 0 USD hiện tại; cần chuyển sang Redis/PostgreSQL store nếu scale ngang trong tương lai.
