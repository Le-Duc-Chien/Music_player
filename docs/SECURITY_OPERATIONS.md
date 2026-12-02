# MY MUSIC — SECURITY OPERATIONS RUNBOOK

**Phiên bản:** v1.0.0  
**Cập nhật:** 2026-12-02

---

## 1. Quản trị MFA cho tài khoản ADMIN (`FIND-001`)

- **Bắt buộc ở Production:** `ADMIN_REQUIRE_MFA=true` (mặc định khi `NODE_ENV=production`).
- **Quy trình kích hoạt (Enrollment):**
  1. Admin đăng nhập → gọi `POST /api/auth/mfa/setup` → nhận `otpauthUri` & `secret` (chỉ hiển thị 1 lần, quét bằng Google Authenticator / Authy / Bitwarden / 1Password).
  2. Nhập mã 6 số vào `POST /api/auth/mfa/confirm` → hệ thống kích hoạt `mfaEnabled=true` và trả **8 mã khôi phục (Recovery Codes)** một lần duy nhất. Lưu 8 mã này offline an toàn.
- **Khôi phục khẩn cấp khi mất thiết bị MFA + hết Recovery Codes (Operator CLI trên Cloud VM):**
  ```bash
  docker exec -it mymusic-backend node dist/scripts/reset-mfa.js <admin_username> --confirm
  ```
  Lệnh sẽ tắt MFA, xóa toàn bộ recovery codes cũ và **thu hồi toàn bộ phiên đăng nhập** của tài khoản đó để Admin thiết lập lại MFA ở lần đăng nhập kế tiếp.

---

## 2. Quản lý Phiên (Session) & Mật khẩu

- **Đổi mật khẩu tự phục vụ (người dùng đã đăng nhập):** `POST /api/auth/change-password` (yêu cầu mật khẩu hiện tại, tối thiểu 8 ký tự cho `MEMBER` / 12 ký tự cho `ADMIN`, tự động thu hồi mọi phiên trên thiết bị khác).
- **Đổi mật khẩu khẩn cấp qua CLI trên Cloud VM:**
  ```bash
  docker exec -it mymusic-backend node dist/scripts/change-password.js <username>
  ```
- **Đăng xuất toàn bộ thiết bị:** `POST /api/auth/logout-all` (xóa toàn bộ bản ghi `sessions` của user).
- **Idle Timeout & Giới hạn phiên:** `ADMIN` tự hết hạn sau `4h` không hoạt động (`ADMIN_IDLE_TIMEOUT_HOURS`), `MEMBER` sau `24h` (`SESSION_IDLE_TIMEOUT_HOURS`), tối đa `5` phiên đồng thời / tài khoản.

---

## 3. Giám sát Security Audit Logs

Backend ghi structured logs chuẩn `[SECURITY] <EVENT> timestamp=...` ra stdout (được Docker `json-file` xoay vòng `10m x 5`):
- `AUTH_FAILED`, `AUTH_LOCKED`, `CSRF_FAILED`, `MFA_FAILED` (mức `warn`)
- `MFA_SETUP_STARTED`, `MFA_ENABLED`, `MFA_VERIFIED`, `MFA_RECOVERY_USED`, `MFA_DISABLED`, `PASSWORD_CHANGED`, `SESSION_LOGOUT_ALL`, `USER_CREATED`, `USER_ROLE_CHANGED`, `USER_STATUS_CHANGED`, `USER_DELETED`, `SHARE_CREATED`, `SHARE_REVOKED`, `SONG_PERMANENT_DELETE` (mức `info`)
- **Kiểm tra nhanh trên VM:** `docker logs --since 24h mymusic-backend 2>&1 | grep '\[SECURITY\]'`
- **Caddy Access Log:** `/data/logs/access.log` (trong volume `mymusic_caddy_data`) tự động redact token trên `/api/shares/*` và `/share/*`, xóa header `Cookie` và `Authorization`.

---

## 4. Quy trình Secret Rotation

1. **`POSTGRES_PASSWORD` & `POSTGRES_APP_PASSWORD`:** Cập nhật mật khẩu trong PostgreSQL (`ALTER ROLE mymusic_app WITH PASSWORD '...'`), cập nhật `.env.production` (`chmod 600`), khởi động lại `backend`.
2. **`MFA_ENCRYPTION_KEY`:** Không thay đổi trực tiếp nếu đã có Admin bật MFA mà chưa chạy script re-encrypt (hoặc yêu cầu Admin tắt MFA → đổi key → bật lại MFA).
3. **`DUCKDNS_TOKEN`:** Tạo lại token trên DuckDNS → cập nhật `.env.production` → chạy thử `bash scripts/duckdns-update.sh`.
4. **`BACKUP_ENCRYPTION_KEY_FILE` (`/etc/mymusic/backup.key`):** Giữ bản sao cũ để giải mã các bản backup lịch sử trước ngày xoay key; tạo key mới cho chu kỳ backup tiếp theo.

---

## 5. Incident Response (Ứng phó sự cố)

1. **Nghi ngờ lộ tài khoản ADMIN:** Chạy `change-password.js` (thu hồi mọi session) + `reset-mfa.js` nếu nghi lộ thiết bị + kiểm tra `[SECURITY]` logs và `GET /api/shares?scope=all` để thu hồi mọi share link bất thường.
2. **Nghi ngờ lộ Share Link công khai:** Admin gọi `DELETE /api/shares/:id` (có hiệu lực `410 Gone` tức thì, cover không cache `no-store`).
3. **Brute-force / DoS:** Kiểm tra `scripts/monitor.sh`, kiểm tra IP nguồn trong Caddy log, chặn IP ở UFW (`sudo ufw insert 1 deny from <IP>`).

---

## 6. Theo dõi Dependency Advisory (Prisma v6 CLI-only)

- **Hiện trạng (`2026-12-02`):**
  - `client/`: **0 vulnerabilities**.
  - `server/` production runtime (`express`, `zod@4.6.7`, `argon2`, `multer`, `helmet`, `file-type`, `music-metadata`, `@prisma/client`): **0 runtime vulnerabilities**.
  - `server/` dev/CLI (`vitest@5.1.2`): **0 Critical vulnerabilities** (`tinypool` đã được loại bỏ).
  - **Advisory đang theo dõi (CLI-only):** `deepmerge-ts@7.1.5` (`GHSA-ggr8-5vv4-36mx`) & `effect@3.21.0` (`GHSA-7589-6fvf-x4pw`) chỉ tồn tại trong `@prisma/config@6.19.3` (công cụ CLI của `prisma@6.19.3`, **không** được nạp hay gọi bởi Express runtime).
- **Kế hoạch nâng cấp an toàn:** Không nâng ép lên Prisma v7 trong giai đoạn ổn định hiện tại vì thay đổi breaking (cấu trúc `prisma.config.ts` & generator). Theo dõi bản vá Prisma `6.x` hoặc lập kế hoạch nhánh riêng kiểm thử đầy đủ khi chuyển lên Prisma v7.
