# MY MUSIC — OWASP ASVS 5.0.0 COMPLIANCE CHECKLIST

**Ngày đánh giá:** 2026-12-02  
**Phiên bản tham chiếu:** OWASP Application Security Verification Standard (ASVS) 5.0.0 & OWASP Top 10:2025  
**Mục tiêu đối chiếu:** Level 2 (Standard — ứng dụng xử lý tài khoản đa người dùng, tệp riêng tư và giao diện quản trị qua Internet).

> [!NOTE]
> Đây là bảng đối chiếu kỹ thuật nội bộ (Gap Assessment), **không phải** chứng nhận OWASP ASVS độc lập.

---

## Tổng hợp trạng thái theo chương OWASP ASVS 5.0.0 (Before → After Remediation)

| Chương ASVS 5.0.0 | Phạm vi | Trước Remediation | Sau Remediation | Ghi chú chính |
|---|---|---|---|---|
| **V1 — Encoding and Sanitization** | XSS, SQLi, Output Encoding | PARTIAL | **PASS** | Prisma SQLi + React JSX + `validateDataUriImage()` chặn SVG/external URL (`FIND-003` FIXED) |
| **V2 — Validation and Business Logic** | Input Validation, Mass Assignment, Quota | PARTIAL | **PASS** | Zod v4 + UUID param validation toàn bộ Phase 5 (`FIND-009`) + Share quota/TTL (`FIND-004`) |
| **V3 — Web Frontend Security** | CSP, CORS, CSRF, Security Headers | PARTIAL | **PASS** *(Minor Info)* | `timingSafeEqualHex` UTF-8 FIXED (`FIND-010`), `CORP: same-origin` prod (`FIND-018`) |
| **V4 — API and Web Service** | REST Security, Rate Limit, Error Handling | PARTIAL | **PASS** | IP + per-account lockout (`FIND-014`), concurrent stream cap (`FIND-011`), `P2023`/`P2000` → `400` |
| **V5 — File Handling** | Upload, Magic Bytes, Path Traversal, Storage | PARTIAL | **PASS** | Ownership trước buffer, kiểm tra pixel decompression bomb, temp sweeper & `finally` cleanup (`FIND-003`, `FIND-011`) |
| **V6 — Authentication** | Passwords, Argon2id, Brute Force, MFA | FAIL | **PASS** | Admin TOTP MFA + recovery codes (`FIND-001`), password policy 8/12 + `change-password` + `seed.ts` guard (`FIND-005`), chống enumeration (`FIND-006`) |
| **V7 — Session Management** | Cookie Flags, Entropy, Expiry, Rotation | PARTIAL | **PASS** | Idle timeout (4h/24h), rotation on re-login, cap 5 sessions, revoke on role change, `logout-all` (`FIND-008`) |
| **V8 — Authorization** | RBAC, IDOR, Ownership, Least Privilege | PARTIAL | **PASS** | Share quota/TTL + Admin governance `scope=all` & revoke (`FIND-004`) |
| **V11 — Cryptography** | Hashing, Randomness, Secrets at Rest | PARTIAL | **PASS (IaC)** | AES-256-GCM MFA secrets, SHA-256 `ShareLink.tokenHash`, AES-256-CBC encrypted backups (`FIND-007`, `FIND-012`) |
| **V12 — Secure Communication** | TLS, HTTPS, HSTS | NOT VERIFIED | **NOT VERIFIED** | Conditional HSTS trên `@https_only` (`FIND-018`); chờ xác minh domain/TLS live (`NV-04`) |
| **V13 — Configuration** | Env Validation, DB Least Privilege, Docker | PARTIAL | **PASS (IaC) / NOT VERIFIED (OCI)** | Role `mymusic_app` DML-only, pinned Docker tags, non-root Caddy, `read_only`, `cap_drop: [ALL]`, migrator tách biệt (`FIND-002`, `FIND-012`, `FIND-013`) |
| **V15 — Secure Coding & Architecture** | Dependencies, Supply Chain | FAIL | **PASS (Runtime)** | `zod@4.6.7` & `vitest@5.1.2` (0 runtime CVE, 0 Critical); còn 2 CLI-only `@prisma/config` advisories |
| **V16 — Security Logging & Error Handling** | Audit Logs, No Secret Leakage | PARTIAL | **PASS** | Caddy redact `/api/shares/*` & `/share/*` tokens (`FIND-007`), `securityLog.ts` audit events (`FIND-019`) |

---

## Đối chiếu chi tiết từng yêu cầu trọng yếu

| ASVS Ref | Yêu cầu kiểm soát | Trạng thái | Bằng chứng / Finding |
|---|---|---|---|
| V1.2 / V1.3 | Tham số hóa truy vấn SQL (chống SQLi) | **PASS** | 100% Prisma ORM parameterized queries |
| V1.2 / V1.5 | Chống XSS qua auto-escaping & lọc URI/SVG | **FAIL** | React JSX PASS (0 unsafe sinks), nhưng `avatar`/`coverPath` cho phép `data:image/svg+xml` (`FIND-003`) |
| V2.2 | Xác thực định dạng & giới hạn tất cả input (body, query, params) | **FAIL** | Thiếu UUID param check trên 12 endpoints Phase 5 & upload overrides (`FIND-009`) |
| V2.3 | Chống Mass Assignment (chỉ cập nhật field cho phép) | **PASS** | Zod schema whitelist + explicit Prisma `data` mapping |
| V3.4 | Security Headers (HSTS, X-Content-Type-Options, X-Frame-Options, CSP, Referrer-Policy) | **PASS** *(Minor)* | Helmet + Caddy đầy đủ (`app.ts:19-42`, `Caddyfile:33-42`); lưu ý `FIND-018`, `FIND-020` |
| V3.5 | Chống CSRF trên mọi thao tác thay đổi trạng thái | **PARTIAL** | `SameSite=Lax` + server-stored `X-CSRF-Token` tốt; bug UTF-8 `timingSafeEqualHex` (`FIND-010`) |
| V4.1 / V4.2 | CORS allowlist nghiêm ngặt, từ chối sạch origin lạ | **PASS** | `app.ts:45-59`, trả `403` |
| V5.2 | Kiểm tra kích thước, định dạng thực (magic bytes), đổi tên UUID | **PARTIAL** | Audio upload PASS (`fileValidation.ts`); cover buffer trước authz & rò temp file (`FIND-011`) |
| V5.3 | Lưu file ngoài web root, chặn Path Traversal | **PASS** | `FilesystemStorage.resolveSafePath()`, tách biệt `/srv/www` và `/srv/mymusic/storage` |
| V6.2 | Chính sách mật khẩu (tối thiểu 8+ ký tự, không default prod, cho đổi pass) | **FAIL** | Min 6 ký tự, `seed.ts` hardcode pass yếu, thiếu API tự đổi mật khẩu (`FIND-005`) |
| V6.2 | Hash mật khẩu bằng Argon2id cấu hình an toàn | **PASS** | Argon2id `memoryCost: 65536`, `timeCost: 3`, `parallelism: 1` (`utils/crypto.ts`) |
| V6.3 | Chống Brute Force (IP + tài khoản) & Account Enumeration | **FAIL** | Có IP rate limit; thiếu per-account lockout (`FIND-014`) và lộ enumeration `403`/timing (`FIND-006`) |
| V6.3 / V6.4 | Xác thực đa yếu tố (MFA) cho tài khoản đặc quyền (`ADMIN`) | **FAIL** | Chưa triển khai MFA (`FIND-001`) |
| V7.2 | Token phiên entropy >= 128-bit, lưu dạng hash trong DB | **PASS** | 256-bit `randomBytes(32)` + SHA-256 `tokenHash` |
| V7.3 | Cookie `HttpOnly`, `Secure`, `SameSite`, Idle Timeout & Absolute Timeout | **PARTIAL** | Đạt flags & absolute timeout 168h; thiếu idle timeout (`FIND-008`) |
| V7.4 | Thu hồi session khi logout, disable, đổi mật khẩu, đổi vai trò | **PARTIAL** | Đạt cho logout/disable/CLI change-password; thiếu khi `updateRole` & re-login (`FIND-008`) |
| V8.2 / V8.3 | Kiểm tra RBAC & Ownership phía server cho mọi tài nguyên | **PARTIAL** | Playlists/Favorites/History/Users PASS; `MEMBER` share công khai được mọi bài hát kho chung (`FIND-004`) |
| V11.3 / V11.4 | Bảo vệ token & bản sao lưu dữ liệu nhạy cảm at-rest | **FAIL** | `ShareLink.token` plaintext (`FIND-007`), backup `pg_dump` chưa mã hóa (`FIND-012`) |
| V12.1 | TLS 1.2/1.3 & chứng chỉ hợp lệ trên Production | **NOT VERIFIED** | Chưa cấp phát OCI VM & domain live (`NV-04`) |
| V13.2 / V13.4 | Least-privilege DB user & Container Hardening | **FAIL** | Backend dùng DB superuser (`FIND-012`), Caddy `root` & unpinned images (`FIND-013`) |
| V15.2 | Quản lý lỗ hổng thư viện bên thứ 3 (SCA / Supply Chain) | **FAIL** | `zod` High runtime + `npx prisma` lúc boot container (`FIND-002`) |
| V16.2 / V16.4 | Ghi log bảo mật đầy đủ, không ghi secret/token vào log | **FAIL** | Caddy ghi `ShareLink.token` vào access log (`FIND-007`); thiếu audit log sự kiện quản trị (`FIND-019`) |
