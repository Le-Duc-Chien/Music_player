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

---

## Phase 5 — Playlists, Favorites, Listening History & Music Sharing (Đã triển khai)

### Playlists (`/api/playlists` — Private per user, yêu cầu Auth + CSRF cho mutation)
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/playlists` | Auth (Owner) | Danh sách Playlist của tài khoản (hỗ trợ `search`, `page`, `limit`) |
| `POST` | `/api/playlists` | Auth + CSRF | Tạo Playlist mới (hỗ trợ `songId` để tạo kèm bài hát đầu tiên) |
| `GET` | `/api/playlists/:id` | Owner (`403` nếu khác user) | Xem chi tiết Playlist kèm danh sách bài hát theo `position ASC` |
| `PATCH` | `/api/playlists/:id` | Owner + CSRF | Đổi tên, mô tả, ảnh bìa, màu chủ đạo |
| `DELETE` | `/api/playlists/:id` | Owner + CSRF | Xóa Playlist (không xóa `Song` và file nhạc gốc) |
| `POST` | `/api/playlists/:id/songs` | Owner + CSRF | Thêm bài hát vào Playlist (`409 Conflict` nếu trùng) |
| `DELETE` | `/api/playlists/:id/songs/:songId` | Owner + CSRF | Xóa bài hát khỏi Playlist và tự động dồn lại `position` |
| `PATCH` | `/api/playlists/:id/reorder` | Owner + CSRF | Sắp xếp lại thứ tự bài hát bằng mảng `songIds` trong transaction |

### Favorites (`/api/favorites` — Per user)
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/favorites` | Auth (Owner) | Danh sách bài hát yêu thích của tài khoản (`createdAt DESC`) |
| `POST` | `/api/favorites/:songId` | Auth + CSRF | Thêm bài hát yêu thích (`409 Conflict` nếu đã yêu thích) |
| `DELETE` | `/api/favorites/:songId` | Auth + CSRF | Bỏ yêu thích |

### Listening History (`/api/history` — Per user)
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/history` | Auth (Owner) | Lịch sử nghe nhạc phân trang (`playedAt DESC`), chỉ trả dữ liệu của chính user |
| `POST` | `/api/history` | Auth + CSRF | Ghi nhận lượt nghe khi đạt ngưỡng (`>= min(30s, 50% duration)`) + chống trùng 60s cooldown + tăng `playCount` |
| `DELETE` | `/api/history/:id` | Owner + CSRF | Xóa một bản ghi lịch sử (`403` nếu thuộc user khác) |
| `DELETE` | `/api/history` | Auth + CSRF | Xóa toàn bộ lịch sử nghe của tài khoản hiện tại |

### Music Sharing (`/api/shares`)
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/shares` | Auth (Owner) | Danh sách các liên kết chia sẻ đã tạo bởi tài khoản |
| `POST` | `/api/shares` | Auth + CSRF | Tạo link chia sẻ cho `SONG` hoặc `PLAYLIST` (chỉ chủ sở hữu mới chia sẻ được playlist của mình), hỗ trợ `expiresInHours` / `expiresAt` |
| `PATCH` | `/api/shares/:id` | Owner + CSRF | Bật/tắt (`isActive`) hoặc cập nhật hạn hiệu lực |
| `DELETE` | `/api/shares/:id` | Owner + CSRF | Thu hồi vĩnh viễn liên kết chia sẻ (`revokedAt`) |
| `GET` | `/api/shares/:token` | Public (Read-only) | Trả metadata an toàn của bài hát/playlist được chia sẻ (`410 Gone` nếu tắt/thu hồi/hết hạn, không lộ `storagePath` hay dữ liệu riêng tư) |
| `GET` | `/api/shares/:token/stream/:songId` | Public (Token-scoped) | HTTP Range Streaming (`200`/`206`/`416`) chỉ cho đúng bài hát nằm trong phạm vi token (`403` chống IDOR) |
| `GET` | `/api/shares/:token/cover/:songId` | Public (Token-scoped) | Ảnh bìa bài hát trong phạm vi token |

---

## 9. Health Check & Production Security Controls (Phase 6–7)
| Method | Endpoint | Auth | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Kiểm tra sống thực tế PostgreSQL (`SELECT 1`) & quyền đọc/ghi `STORAGE_ROOT` (`200 ok` / `503 degraded`) |

- **Rate Limiting:**
  - `POST /api/auth/login`: tối đa 15 lần / 15 phút (`RATE_LIMITED`, HTTP `429`).
  - `GET /api/shares/:token`: tối đa 60 lần / phút (chống dò token).
  - `GET /api/shares/:token/stream/:songId` & `/cover/:songId`: tối đa 180 lần / phút.
  - Toàn bộ `/api/*`: tối đa 200 lần / phút.
- **CORS & Security Headers:** Origin không thuộc `CORS_ORIGINS` bị từ chối với HTTP `403 Forbidden`. Mọi phản hồi đi kèm `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Content-Security-Policy`, và ẩn `X-Powered-By`.
