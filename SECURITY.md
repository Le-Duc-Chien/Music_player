# My Music — Production Security Architecture & Policy

Tài liệu này mô tả các lớp bảo mật đã được triển khai và kiểm chứng trong **My Music** (Phases 2–7) theo nguyên tắc **0 USD/tháng, Cloud-Only, Defense-in-Depth**.

---

## 1. Authentication & Session Security
- **Password Hashing:** Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`). Mật khẩu gốc không bao giờ được lưu hoặc in ra log.
- **Session Storage:** Token phiên 256-bit (`crypto.randomBytes(32)`) chỉ gửi tới trình duyệt qua cookie `mymusic_session` (`HttpOnly`, `Secure` ở production, `SameSite=Lax`). Database chỉ lưu `SHA-256(rawToken)` (`tokenHash`).
- **Session Invalidation:**
  - Phiên hết hạn (`expiresAt <= now`) bị từ chối `401` và tự động xóa khỏi PostgreSQL.
  - Tài khoản bị `ADMIN` vô hiệu hóa (`DISABLED`) bị chặn ngay lập tức (`403`) và xóa phiên.
  - Đổi mật khẩu qua CLI `server/scripts/change-password.ts` tự động thu hồi toàn bộ phiên đang hoạt động của user đó.
- **CSRF Protection:** Double-submit kết hợp server-side verification với so sánh constant-time (`timingSafeEqualHex`) qua header `X-CSRF-Token` trên mọi request `POST`, `PUT`, `PATCH`, `DELETE`.
- **No Public Demo Credentials in Production:** Hộp tài khoản mẫu trên `LoginPage.tsx` bị ẩn hoàn toàn trong production build (`import.meta.env.DEV` only).

### Quy trình đổi mật khẩu Production an toàn
Chạy trực tiếp trên Cloud VM (không truyền mật khẩu qua tham số dòng lệnh hay chat):
```bash
docker exec -it mymusic-backend npx tsx scripts/change-password.ts admin
```
Script yêu cầu mật khẩu tối thiểu 12 ký tự (nhập ẩn trên TTY), băm Argon2id và thu hồi toàn bộ session cũ.

---

## 2. Authorization (RBAC) & Sharing Security
- **RBAC:** `ADMIN` quản lý user (`GET/POST/PATCH /api/users`) và là vai trò duy nhất được upload/tạo nhạc (`POST /api/songs/upload`, `POST /api/songs`). `MEMBER` bị chặn `403`.
- **Shared Library vs. Private Data:**
  - Thư viện nhạc chung (`songs`, `albums`) cho phép mọi tài khoản đã đăng nhập đọc & nghe nhạc, nhưng chỉ chủ sở hữu hoặc `ADMIN` được sửa/xóa.
  - `Playlist`, `Favorite`, `ListeningHistory`, `ShareLink` hoàn toàn riêng tư theo từng user (`403` nếu truy cập trái phép).
- **Guest Sharing (`/share/:token`):**
  - Token ngẫu nhiên bằng `crypto.randomBytes` (entropy cao).
  - Kiểm tra chặt chẽ `isActive`, `isRevoked` (`410 Gone`), và `expiresAt` (`410 Gone`).
  - Phạm vi truy cập bị khóa đúng bài hát hoặc danh sách bài thuộc Playlist được chia sẻ (`403` chống IDOR nếu cố truyền `songId` ngoài phạm vi share).
  - Guest tuyệt đối không gọi được API quản lý user, không chỉnh sửa dữ liệu, không thấy `storagePath` hay thông tin riêng tư của chủ sở hữu.
  - Có rate limiter riêng: `shareRateLimiter` (60 req/phút) và `shareMediaRateLimiter` (180 req/phút).

---

## 3. Application & HTTP Security Headers
- **Helmet + Caddy Headers:**
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (production HTTPS)
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
  - `Content-Security-Policy`: tương thích React SPA, Tailwind inline styles (`--user-accent`), ảnh bìa `data:`/`blob:`, và HTML5 Audio `media-src 'self' blob:`, chặn `object-src 'none'` và `frame-ancestors 'none'`.
  - Ẩn hoàn toàn `Server` và `X-Powered-By`.
- **CORS Allowlist:** Chỉ chấp nhận origin nằm trong `CORS_ORIGINS`; origin lạ trả `403 Forbidden` (không rò rỉ stack trace `500`).
- **Upload & Filesystem Security:**
  - Xác thực magic bytes (`file-type`), giới hạn kích thước, đổi tên sang UUID.
  - `FilesystemStorage.resolveSafePath()` chặn tuyệt đối path traversal (`../`, `..\\`, null bytes).
- **SQL Injection:** 100% truy vấn thông qua Prisma parameterized queries.

---

## 4. Network, Firewall & Operational Security
- **Minimum Public Ports:** Chỉ mở TCP `22` (SSH key-only), `80` (HTTP redirect & ACME), `443` TCP/UDP (HTTPS). PostgreSQL (`5432`) và Backend (`3001`) không mở ra Internet.
- **SSH Hardening:** Script [scripts/security-hardening-vm.sh](scripts/security-hardening-vm.sh) chỉ tắt `PasswordAuthentication` sau khi xác minh `authorized_keys` có public key hợp lệ để tránh khóa quản trị viên.
- **Log Rotation:** Docker `json-file` (`10m` x 5 files) + Caddy access log rotation (`10mb` x 5 files, 168h).
- **Zero-Cost Monitoring:** [scripts/monitor.sh](scripts/monitor.sh) chạy cron cục bộ trên Cloud VM để kiểm tra `/api/health` (DB + Storage), dung lượng ổ đĩa (cảnh báo ≥ 85%), hạn chứng chỉ TLS (cảnh báo < 21 ngày), số lần container restart, và số lần đăng nhập thất bại (`[SECURITY] AUTH_FAILED`) trong 24h mà không gửi dữ liệu ra bên thứ 3.
