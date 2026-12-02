# MY MUSIC — COMPREHENSIVE SECURITY AUDIT REPORT

**Dự án:** My Music (Cloud-Only 0 USD Personal/Family Music Streaming Platform)  
**Ngày kiểm toán:** 2026-12-02  
**Phạm vi:** Source Code (`server/`, `client/`), Database Schema & Migrations (`server/prisma/`), Storage & Streaming Pipeline, Share Links, Docker & Reverse Proxy (`docker-compose.yml`, `deploy/Caddyfile`, `Dockerfile`), Cloud Ops Scripts (`scripts/`), Secrets & Dependencies (`package-lock.json`, Git History).  
**Loại hình:** **AUDIT ONLY (Read-Only Assessment)** — Không chỉnh sửa source code, không thay đổi Database, không triển khai bản vá, không tác động Production.  
**Tiêu chuẩn đối chiếu:** OWASP ASVS 5.0.0, OWASP Top 10:2025, OWASP Cheat Sheet Series (Authentication, Authorization, Session Management, File Upload, REST Security, Logging), Node.js / PostgreSQL / Docker Security Best Practices.

> [!IMPORTANT]
> **Tuyên bố phạm vi & chứng nhận:** Tài liệu này là báo cáo đánh giá đối chiếu bảo mật nội bộ (Security Assessment), **không phải** chứng nhận độc lập OWASP ASVS Certification và **không** tuyên bố hệ thống an toàn tuyệt đối.

---

## 1. Kết luận kiểm toán (Audit Verdict — Before & After Remediation)

| Hạng mục | Trước Remediation (Audit) | Sau Phase Security Remediation |
|---|---|---|
| **Trạng thái tổng thể** | `SECURE WITH LIMITATIONS` | **`REMEDIATION PARTIALLY COMPLETED`** *(Toàn bộ 19/19 findings trong source/IaC `FIND-001`–`FIND-019` đã khắc phục & kiểm thử `39/39 PASS`; còn 7 mục hạ tầng OCI `NV-01`–`NV-07` ở trạng thái `NOT VERIFIED` do chưa cấp phát Cloud VM và 2 advisory CLI-only `@prisma/config` không thuộc runtime)* |
| **Khả năng đưa lên Production** | Chưa khuyến nghị | **Sẵn sàng triển khai lên OCI VM để xác minh 7 mục `NV-01`–`NV-07` trước khi mở công khai** |
| **Tổng số khu vực đã kiểm toán** | 10 khu vực | 10 khu vực (re-verified) |
| **Tổng số Endpoint đã kiểm tra** | 53 endpoints | **60 endpoints** (+7 endpoints mới: `/auth/logout-all`, `/auth/change-password`, `/auth/mfa/setup`, `/confirm`, `/verify`, `/disable`, `/shares?scope=all`) |
| **Tổng số Security Test Cases** | 35 (`SEC-001`–`SEC-035`) | **47 test cases** (`SEC-001`–`SEC-035` + `SEC-036`–`SEC-047`) & **39/39 Vitest/Supertest PASS** |
| **Lỗ hổng Critical** | 0 *(2 dev `tinypool`)* | **0** (`vitest@5.1.2` đã loại bỏ `tinypool` Critical) |
| **Lỗ hổng High** | 5 (`FIND-001`–`FIND-005`) | **0 trong runtime** *(5/5 đã khắc phục; ghi chú `@prisma/config` CLI-only High do giữ nguyên Prisma v6 tránh breaking major v7)* |
| **Lỗ hổng Medium** | 9 (`FIND-006`–`FIND-014`) | **0** *(9/9 đã khắc phục & xác minh)* |
| **Lỗ hổng Low** | 5 (`FIND-015`–`FIND-019`) | **0** *(5/5 đã khắc phục & xác minh)* |
| **Phát hiện Informational** | 3 (`FIND-020`–`FIND-022`) | 3 (đã phân loại khuyến nghị kiến trúc) |
| **Số mục NOT VERIFIED** | 7 (`NV-01`–`NV-07`) | **7 (`NV-01`–`NV-07`)** — giữ nguyên `NOT VERIFIED` cho tới khi user cấp phát OCI VM |

---

## 2. Môi trường & Hiện trạng Repository

- **Repository Root:** `D:\Music_player`
- **Git Branch:** `main` (đồng bộ với `origin/main`, 0 thay đổi source code chưa commit; có 1 file untracked `My_Music_Conversation_Export.txt`).
- **Môi trường hiện có:**
  - **Local Development:** Node.js `v24.14.1`, `embedded-postgres` (PostgreSQL 17), Vite dev server (`:5173`), Express API (`:3001`), local `server/.env` (được loại trừ khỏi Git bởi `.gitignore`).
  - **Staging / Production (Cloud OCI Always Free):** Chưa cấp phát VM thật; hiện có đầy đủ mã nguồn IaC/Ops (`docker-compose.yml`, `deploy/Caddyfile`, `scripts/*.sh`, `.env.production.example`).

---

## 3. Điểm mạnh bảo mật đã xác minh (Verified Strengths)

1. **Password Hashing chuẩn mực:** Sử dụng **Argon2id** (`memoryCost: 65536` KiB, `timeCost: 3`, `parallelism: 1`) trong `server/src/utils/crypto.ts`, kèm salt ngẫu nhiên mặc định của thư viện `argon2`. `serializeUser()` luôn loại bỏ `passwordHash` trước khi trả JSON.
2. **Kiến trúc Session Cookie tốt:** Token phiên 256-bit (`crypto.randomBytes(32)`), lưu trong DB dưới dạng `SHA-256(rawToken)` (`Session.tokenHash`), đặt cookie `HttpOnly`, `SameSite=Lax`, `Secure` (mặc định `true` ở production). Không lưu auth token trong `localStorage` hoặc `sessionStorage`.
3. **CSRF Defense-in-Depth:** Kết hợp `SameSite=Lax`, kiểm tra header `X-CSRF-Token` đối chiếu với `session.csrfToken` lưu phía server trên toàn bộ request thay đổi trạng thái (`POST`/`PUT`/`PATCH`/`DELETE`), và CORS allowlist nghiêm ngặt trả `403 Forbidden`.
4. **Chống SQL Injection toàn diện:** 100% truy vấn Database đi qua **Prisma ORM** parameterized queries (kể cả `SELECT 1` trong `/api/health` dùng tagged template `$queryRaw`). Không có nối chuỗi SQL thô.
5. **Cô lập dữ liệu cá nhân (Private Data Isolation):** `Playlist`, `Favorite`, `ListeningHistory` và `ShareLink` (quản trị) đều lấy `userId` từ `req.user.id` (session trên server), không tin `ownerId` từ client, kiểm tra `ownerId !== actor.id` trả `403`.
6. **Upload & Path Traversal Protection tốt:** Audio upload stream ra đĩa (`multer.diskStorage`), kiểm tra extension + magic bytes (`file-type` + fallback header) + cấu trúc container (`music-metadata`), tính SHA-256 chống ghi đè, đổi tên thành UUID (`music/<uuid>.<ext>`), tách khỏi public web root; `FilesystemStorage.resolveSafePath()` chặn `../`, `..\`, null byte, ổ đĩa Windows.
7. **Streaming & Resource Cleanup:** `GET /api/songs/:id/stream` và `GET /api/shares/:token/stream/:songId` xác thực trước khi mở file, đọc bằng stream 64KB (`highWaterMark`), xử lý RFC 9110 single byte range (`206`/`200`/`416`), và hủy stream (`stream.destroy()`) khi client ngắt kết nối (`aborted`/`close`). Không lộ `storagePath` vật lý qua `serializeSong()`.
8. **Frontend XSS Hygiene & Clean Client Dependencies:** 0 sink nguy hiểm (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `document.write`) trong toàn bộ `client/src/`; `client/` đạt `0 vulnerabilities` trên `npm audit`; hộp tài khoản mẫu bị loại bỏ khỏi production bundle (`import.meta.env.DEV`).
9. **Network Segmentation trong IaC:** `docker-compose.yml` không publish port `5432` (PostgreSQL) hay `3001` (Backend) ra host/Internet; chỉ Caddy mở `80/443`. Backend container chạy non-root (`uid 1001`).

---

## 4. Điểm yếu chính & 10 Rủi ro lớn nhất (Top 10 Risks)

| Xếp hạng | Finding ID | Mức độ | Tóm tắt rủi ro |
|---|---|---|---|
| **1** | `FIND-001` | **HIGH** | Thiếu MFA (TOTP/WebAuthn) và recovery codes cho tài khoản `ADMIN`. |
| **2** | `FIND-002` | **HIGH** | Lỗ hổng `zod <4.6.6` (High, `GHSA-mrhx-c7xc-m3w5`) trong production runtime + `docker-entrypoint.sh` gọi `npx prisma migrate deploy` khi `prisma` nằm ở `devDependencies` (nguy cơ tải package từ Internet lúc boot/lỗi khởi động) + 2 CVE Critical trên `tinypool` (dev). |
| **3** | `FIND-003` | **HIGH** | Các trường `avatar` và `coverPath` chấp nhận chuỗi bất kỳ tới 2MB không kiểm tra URL scheme/MIME (cho phép `data:image/svg+xml`, URL ngoài hoặc phình DB). |
| **4** | `FIND-004` | **HIGH** | Bất kỳ `MEMBER` nào cũng có thể tạo không giới hạn `ShareLink` công khai không hết hạn cho bất kỳ bài hát nào trong thư viện chung (nguy cơ rò rỉ toàn bộ kho nhạc). |
| **5** | `FIND-005` | **HIGH** | `prisma/seed.ts` không chặn chạy ở `NODE_ENV=production` và hardcode mật khẩu yếu (`admin123`, `user123`); API tạo user chỉ yêu cầu tối thiểu 6 ký tự; thiếu API tự đổi mật khẩu cho người dùng. |
| **6** | `FIND-006` | **MEDIUM** | Account Enumeration khi login: tài khoản `DISABLED` trả `403` trước khi kiểm tra mật khẩu (vs `401`), đồng thời tồn tại timing side-channel (~5ms vs ~177ms Argon2id) giữa user không tồn tại và user tồn tại. |
| **7** | `FIND-007` | **MEDIUM** | `ShareLink.token` lưu dạng plaintext trong PostgreSQL và bị ghi nguyên vẹn vào Caddy JSON access logs (`/data/logs/access.log`). |
| **8** | `FIND-008` | **MEDIUM** | Thiếu idle timeout cho session (cố định 168h), không thu hồi session cũ khi re-login hoặc khi Admin hạ quyền (`updateRole`), thiếu giới hạn phiên đồng thời & API "Đăng xuất tất cả thiết bị". |
| **9** | `FIND-011` | **MEDIUM** | Nguy cơ cạn kiệt tài nguyên (DoS): `POST /api/songs/upload` đọc cover tới 100MB vào RAM & rò file tạm khi thiếu audio; `POST /api/songs/:id/cover` buffer 5MB vào RAM trước khi kiểm tra ownership; không giới hạn kết nối streaming đồng thời, không quota lưu trữ, không dọn file mồ côi `storage/temp/`. |
| **10** | `FIND-012` & `FIND-013` | **MEDIUM** | Backend kết nối PostgreSQL bằng superuser (`POSTGRES_USER`), backup chưa mã hóa at-rest; Docker image chưa pin digest/version, Caddy chạy `root`, thiếu `read_only`/`cap_drop`/resource limits. |

---

## 5. Đánh giá ma trận rủi ro (Risk Assessment Matrix)

| Mức độ | Số lượng Confirmed | Tác động chính | Thời hạn khắc phục đề xuất |
|---|---:|---|---|
| **CRITICAL** | 0 | — | — |
| **HIGH** | 5 | Chiếm quyền Admin nếu lộ mật khẩu, supply-chain/DoS runtime, rò rỉ kho nhạc qua share, lưu trữ payload/SVG trong avatar/cover, tài khoản mặc định yếu | **P0 — Trước khi mở Production** |
| **MEDIUM** | 9 | Lộ danh sách tài khoản, lộ share token qua DB/log, DoS RAM/stream/disk, 500 error do thiếu validate UUID/UTF-8, thiếu least-privilege DB & container hardening | **P1 — Trong Phase Security Remediation** |
| **LOW** | 5 | Lộ token trong process list (`ps`), cache cover sau revoke 5 phút, thao túng playCount, file mồ côi khi xóa user, thiếu audit log | **P2 — Sprint bảo mật kế tiếp** |
| **INFORMATIONAL** | 3 | Cải tiến CSP/cookie prefix `__Host-`, làm rõ `video/mp4` → `M4A`, lưu ý rate-limit in-memory | **P3 — Cải tiến dài hạn** |

---

## 6. Khu vực chưa thể xác minh (NOT VERIFIED)

Do hạ tầng Oracle Cloud Always Free VM chưa được cấp phát và kiểm toán tuân thủ nguyên tắc không tác động Production:

1. **NV-01:** Cấu hình OCI Security Lists / NSG và UFW thực tế trên Cloud VM (xác nhận port `5432`, `3001` không mở ra Internet).
2. **NV-02:** Cấu hình SSH thực tế (`/etc/ssh/sshd_config`, `authorized_keys`, `PermitRootLogin no`, `PasswordAuthentication no`).
3. **NV-03:** Bản vá hệ điều hành Ubuntu, `unattended-upgrades`, quyền thư mục vật lý `/srv/mymusic/storage` và `/srv/mymusic/backups`.
4. **NV-04:** Chứng chỉ TLS Let's Encrypt thực tế, giao thức TLS 1.2/1.3, cipher suites và HSTS trên domain DuckDNS thật.
5. **NV-05:** Cấu hình Docker daemon, không lộ `/var/run/docker.sock`, và quét lỗ hổng image runtime bằng Trivy/Grype.
6. **NV-06:** Cấu hình PostgreSQL thực tế trong container (`pg_hba.conf`, `listen_addresses`, `max_connections`, `log_statement`).
7. **NV-07:** File `.env.production` thực tế trên Cloud VM (quyền `600`, độ mạnh mật khẩu DB và DuckDNS token).

---

## 7. Tài liệu kiểm toán liên quan

- [SECURITY_FINDINGS.md](file:///d:/Music_player/docs/security-audit/SECURITY_FINDINGS.md) — Chi tiết toàn bộ 22 phát hiện kèm dòng code, bằng chứng và phương án khắc phục.
- [SECURITY_TEST_PLAN.md](file:///d:/Music_player/docs/security-audit/SECURITY_TEST_PLAN.md) — Chiến lược kiểm thử, ma trận phân quyền 53 API endpoints và phạm vi kiểm thử an toàn.
- [SECURITY_TEST_CASES.md](file:///d:/Music_player/docs/security-audit/SECURITY_TEST_CASES.md) — Chi tiết 35 Security Test Cases (`SEC-001` → `SEC-035`).
- [SECURITY_REMEDIATION_PLAN.md](file:///d:/Music_player/docs/security-audit/SECURITY_REMEDIATION_PLAN.md) — Kế hoạch khắc phục theo thứ tự ưu tiên P0–P3.
- [OWASP_ASVS_CHECKLIST.md](file:///d:/Music_player/docs/security-audit/OWASP_ASVS_CHECKLIST.md) — Bảng đối chiếu OWASP ASVS 5.0.0.
- [SECURITY_ARCHITECTURE.md](file:///d:/Music_player/docs/security-audit/SECURITY_ARCHITECTURE.md) — Kiến trúc bảo mật hiện tại và kiến trúc mục tiêu đề xuất.
