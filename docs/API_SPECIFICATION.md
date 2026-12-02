# API Specification — My Music (Cloud REST API)

> **Trạng thái:**
> - **Đã triển khai (Phase 2, Phase 3 & Phase 4):** `/api/health`, `/api/auth/*`, `/api/users/*`, `/api/albums/*` (`GET /api/albums/:id/songs`), `/api/songs/*` (`POST /api/songs/upload`, `POST /api/songs/upload/batch`, `PATCH /api/songs/:id/album`, `GET/POST/DELETE /api/songs/:id/cover`, `GET /api/songs/:id/stream` hỗ trợ HTTP Range `200`/`206`/`416`, `POST /api/songs/:id/play`, `POST /api/songs/:id/restore`). Xem Postman collection tại [postman_collection.json](file:///D:/Music_player/docs/postman_collection.json).
> - **Kế hoạch (Phase 5–6 — Chưa triển khai):** `/api/shares/*`, `/api/public/share/*`, `/api/admin/system`.
> **Base URL (Production Cloud):** `https://<subdomain>.duckdns.org/api` (qua Caddy reverse proxy + Let's Encrypt HTTPS).

## 1. Quy ước Bảo mật & Xác thực

- **Authentication:** Session-based authentication sử dụng **HttpOnly Cookie** (`Secure`, `SameSite=Lax` trong production).
- **CSRF Protection:** Mọi request thay đổi trạng thái (`POST`, `PUT`, `PATCH`, `DELETE`) yêu cầu header `X-CSRF-Token` khớp với session hiện tại.
- **Rate Limiting:** Giới hạn tần suất cho `/auth/login`, `/upload`, và `/share/:token`.
- **RBAC:** Kiểm tra quyền `ADMIN` / `MEMBER` / `GUEST` trên từng endpoint.

## 2. Authentication & Profile

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Public (Rate-limited) | Xác thực `username` + `password` (Argon2id), cấp HttpOnly Session Cookie + CSRF token |
| `POST` | `/auth/logout` | Authenticated | Hủy session hiện tại & xóa cookie |
| `GET` | `/auth/me` | Authenticated | Trả thông tin user hiện tại, `role`, và `preferences` |
| `PATCH` | `/profile` | Authenticated | Cập nhật `displayName`, `bio`, `avatarColor`, `preferences` của riêng user |
| `POST` | `/profile/avatar` | Authenticated | Upload ảnh đại diện tròn cá nhân |

## 3. Albums & Songs

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/albums` | Authenticated | Lấy danh sách album trong không gian của user |
| `GET` | `/albums/:id` | Authenticated | Lấy chi tiết album & danh sách bài hát |
| `POST` | `/albums` | Authenticated | Tạo album mới (hỗ trợ ảnh bìa thủ công) |
| `PUT` | `/albums/:id` | Owner / Admin | Sửa tên, mô tả, ảnh bìa album |
| `DELETE` | `/albums/:id` | Owner / Admin | Xóa album (đặt `album_id = NULL`, không xóa file nhạc) |
| `GET` | `/songs` | Authenticated | Lấy danh sách bài hát đang hiển thị (`?q=`, `?albumId=`, `?sort=`, `?order=`) |
| `PUT` | `/songs/:id` | Owner / Admin | Sửa metadata bài hát hoặc chuyển album |
| `DELETE` | `/songs/:id` | Authenticated | **Xóa mềm (ẩn bài hát)** khỏi thư viện user (`is_hidden = true`) |
| `POST` | `/songs/:id/like` | Authenticated | Bật/tắt yêu thích bài hát |
| `POST` | `/songs/:id/play` | Authenticated | Ghi nhận lượt phát & `last_played_at` riêng của user |

## 4. Upload & Authenticated Audio Streaming (Phase 3–4)

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `POST` | `/upload/check` | Authenticated (`can_upload`) | Kiểm tra trùng lặp theo `sha256_hash` trước khi upload |
| `POST` | `/upload` | Authenticated (`can_upload`, Rate-limited) | Upload nhiều file (MP3/WAV/FLAC/M4A), kiểm tra magic bytes, lưu tên UUID, trích xuất `music-metadata` + `covers/embedded/`, ưu tiên `covers/manual/` |
| `GET` | `/stream/:songId` | Authenticated | Stream audio có xác thực quyền, hỗ trợ **HTTP Range (`206 Partial Content`)** để tua nhạc |
| `GET` | `/covers/:songId` | Authenticated | Trả ảnh bìa (ưu tiên `manual` → `embedded` → mặc định) |

## 5. Sharing — Chia sẻ cho Guest (Kế hoạch Phase 2–4)

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `POST` | `/shares` | Authenticated | Tạo link chia sẻ bài hát hoặc album (`targetType`, `targetId`, `expiresAt?`) |
| `GET` | `/shares` | Authenticated | Danh sách link chia sẻ đã tạo |
| `DELETE` | `/shares/:id` | Owner / Admin | Thu hồi link chia sẻ ngay lập tức |
| `GET` | `/public/share/:token` | Guest (Public) | Xem metadata bài hát/album qua link chia sẻ hợp lệ (chưa hết hạn/chưa thu hồi) |
| `GET` | `/public/share/:token/stream/:songId` | Guest (Public) | Stream audio (HTTP Range) chỉ cho bài hát nằm trong phạm vi link chia sẻ hợp lệ |

## 6. Admin Endpoints (Chỉ dành cho `ADMIN`)

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/admin/songs` | Admin | Xem toàn bộ file nhạc hệ thống & bài hát đang ở trạng thái ẩn/thùng rác |
| `POST` | `/admin/songs/:id/restore` | Admin | Khôi phục bài hát đã ẩn |
| `DELETE` | `/admin/songs/:id/permanent` | Admin | Xóa hoàn toàn bản ghi DB và file vật lý trên Block Volume |
| `DELETE` | `/admin/trash` | Admin | Dọn sạch toàn bộ file trong thùng rác |
| `GET` | `/admin/users` | Admin | Danh sách tài khoản đã cấp |
| `POST` | `/admin/users` | Admin | Cấp tài khoản mới (chỉ Admin được tạo; hỗ trợ cấp quyền `can_upload`) |
| `DELETE` | `/admin/users/:id` | Admin | Thu hồi tài khoản (không cho tự xóa chính mình) |
| `GET` | `/admin/system` | Admin | Thống kê dung lượng Block Volume, trạng thái backup & sức khỏe dịch vụ |
