# MY MUSIC — RELEASE NOTES (`v1.0.0`)

**Ngày phát hành chuẩn bị:** 2026-12-02  
**Trạng thái:** Release Candidate (Local & Source/IaC Verified — Chờ chủ dự án cấp phát OCI VM để hoàn tất `NV-01`–`NV-07`).

---

## 1. Tính năng chính (Phases 1–8)
- Giao diện Spotify-inspired Dark Mode responsive (Desktop, Tablet, Mobile) kèm tùy chỉnh màu chủ đạo (`--user-accent`).
- Quản lý tài khoản theo mô hình Admin cấp phát độc quyền (`ADMIN` / `MEMBER`), không tự đăng ký công khai.
- Upload file âm thanh thực (`MP3`, `WAV`, `FLAC`, `M4A`) đơn lẻ & hàng loạt, trích xuất `music-metadata` + embedded artwork, phát hiện trùng SHA-256, lưu trữ UUID ngoài PostgreSQL, thùng rác xóa mềm & khôi phục.
- Phát nhạc trực tiếp qua HTTP Range `206 Partial Content`, HTML5 Audio Engine hỗ trợ Background Playback, Queue Drawer, Shuffle, Repeat, tốc độ phát `0.5x–1.5x`.
- Playlist riêng tư (kéo thả sắp xếp), Favorites bền vững, Listening History (ngưỡng `30s`/`50%`, chống trùng `60s`), và Guest Share Links (`/share/:token`) chỉ đọc.

## 2. Security Hardening (`Phase Security Remediation — FIND-001` → `FIND-019`)
- **Admin MFA (`FIND-001`):** Triển khai RFC 6238 TOTP MFA bắt buộc cho `ADMIN` ở Production (`ADMIN_REQUIRE_MFA=true`), mã hóa secret AES-256-GCM, 8 recovery codes SHA-256 dùng 1 lần, phiên tạm `mfa_pending` chặn bypass API, CLI khôi phục `scripts/reset-mfa.ts`.
- **Dependencies & Container Migration (`FIND-002`):** Nâng `zod@4.6.7` (0 runtime CVE) & `vitest@5.1.2` (0 Critical dev CVE); tách container `migrate` dùng locked Prisma CLI, loại bỏ hoàn toàn `npx` runtime.
- **Image & Input Validation (`FIND-003`, `FIND-009`, `FIND-010`):** Chặn SVG/URL ngoài/fake MIME/pixel bomb (`> 4096x4096`) cho `avatar`/`coverPath`; gắn UUID validation trên toàn bộ Phase 5 routes; sửa `timingSafeEqualHex` an toàn UTF-8.
- **Share Governance & Privacy (`FIND-004`, `FIND-007`, `FIND-016`):** Quota 20 link & max TTL 30 ngày cho `MEMBER`, `ADMIN` xem `scope=all` & thu hồi mọi link; băm SHA-256 `ShareLink.tokenHash` (migration tự backfill), Caddy redact token trong access log, `Cache-Control: private, no-store` cho share cover.
- **Auth, Session & DoS (`FIND-005`, `FIND-006`, `FIND-008`, `FIND-011`, `FIND-014`, `FIND-017`, `FIND-019`):** Chặn `seed.ts` ở production, password policy 8/12 ký tự + `POST /api/auth/change-password`, chống enumeration/timing (dummy Argon2id + unified `401`), per-account lockout (10 lần/15m), idle timeout + rotation + `logout-all` + revoke on role change, ownership trước buffer cover, cap 6 streams/IP, temp file sweeper, cooldown `playCount`, dọn file khi xóa user, structured `securityLog.ts`.
- **DB, Backup & Docker Hardening (`FIND-012`, `FIND-013`, `FIND-015`, `FIND-018`):** Role PostgreSQL DML-only `mymusic_app`, backup/restore mã hóa AES-256-CBC PBKDF2 600k, pin Docker image versions, non-root Caddy (`uid 1000`), `read_only`, `cap_drop: [ALL]`, `duckdns-update.sh` dùng `curl -K -`, conditional HSTS & route-scoped body limits.

## 3. Known Limitations
- 7 mục OCI VM live (`NV-01`–`NV-07`), Docker local build/run và encrypted `pg_dump`/`pg_restore` drill chưa xác minh do chưa cài Docker trên Windows host và chưa cấp phát OCI VM.
- `style-src 'self' 'unsafe-inline'` được giữ lại cho 53 dynamic inline styles (`--user-accent`/avatar colors) trong React (`FIND-020`); `script-src` khóa chặt `'self'`.
- 2 advisory CLI-only (`deepmerge-ts`, `effect`) trong `@prisma/config@6.19.3` (không thuộc runtime) được theo dõi cho kế hoạch nâng cấp Prisma v7 sau này.
