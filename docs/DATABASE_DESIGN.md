# Database Design — My Music (PostgreSQL + Prisma ORM)

> **Trạng thái:** **Phase 2 & Phase 3 Đã triển khai** 4 bảng cốt lõi (`users`, `sessions`, `albums`, `songs`) bằng **PostgreSQL + Prisma ORM** (`server/prisma/schema.prisma`, migrations `20261201141717_init` và `20261201143535_phase3_upload_metadata_artwork` bổ sung `bitrate`, `sample_rate`, `original_album_title`, `album_artist`, `embedded_cover_path`, `manual_cover_path`). Các bảng mở rộng (`user_song_states`, `share_links`) thuộc **Kế hoạch Phase 4–5** (chưa triển khai).
> **Thay đổi kiến trúc (2026-12-01):** Chuyển từ thiết kế SQLite cục bộ sang **PostgreSQL chạy trên cùng Cloud Server** kết hợp **Prisma ORM** để phục vụ mô hình Cloud-Only, nhiều người dùng (Admin/Member/Guest), phiên đăng nhập (Session) và chia sẻ link.
> **Nguyên tắc bắt buộc:** Database **chỉ lưu metadata**, tuyệt đối không lưu dữ liệu nhị phân của file nhạc hay ảnh bìa.

## 1. Bảng `users`

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY` | Định danh người dùng |
| `username` | `VARCHAR(32)` | `NOT NULL UNIQUE` | Tên đăng nhập |
| `password_hash` | `TEXT` | `NOT NULL` | Hash bằng **Argon2id** |
| `display_name` | `VARCHAR(80)` | `NOT NULL` | Tên hiển thị |
| `bio` | `TEXT` | `NOT NULL DEFAULT ''` | Khẩu hiệu / giới thiệu cá nhân |
| `role` | `ENUM('ADMIN','MEMBER')` | `NOT NULL DEFAULT 'MEMBER'` | Vai trò phân quyền |
| `can_upload` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Quyền upload nhạc (Admin kiểm soát) |
| `avatar_color` | `VARCHAR(16)` | `NOT NULL DEFAULT '#1DB954'` | Màu đại diện |
| `avatar_path` | `TEXT` | `NULL` | Đường dẫn ảnh đại diện trên storage |
| `accent_color` | `VARCHAR(16)` | `NOT NULL DEFAULT '#1DB954'` | Màu chủ đạo cá nhân |
| `compact_mode` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Chế độ danh sách gọn |
| `playback_settings` | `JSONB` | `NOT NULL DEFAULT '{}'` | AutoPlay, Crossfade, Normalize |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm cập nhật |

## 2. Bảng `sessions` (Cookie Session Authentication)

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY` | Session ID (lưu trong HttpOnly Cookie) |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Chủ phiên đăng nhập |
| `csrf_token` | `TEXT` | `NOT NULL` | Token chống tấn công CSRF |
| `user_agent` | `TEXT` | `NULL` | Thông tin thiết bị |
| `ip_address` | `INET` | `NULL` | Địa chỉ IP đăng nhập |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | Thời điểm hết hạn phiên |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm tạo phiên |

## 3. Bảng `albums`

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY` | Định danh album |
| `owner_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Chủ sở hữu album |
| `name` | `VARCHAR(150)` | `NOT NULL` | Tên album |
| `description` | `TEXT` | `NOT NULL DEFAULT ''` | Mô tả album |
| `cover_path` | `TEXT` | `NULL` | Đường dẫn tương đối trong `storage/covers/manual/` |
| `accent_color` | `VARCHAR(16)` | `NOT NULL DEFAULT '#1DB954'` | Màu nhấn |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm cập nhật |

## 4. Bảng `songs`

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY` | Định danh bài hát |
| `uploaded_by` | `UUID` | `NOT NULL REFERENCES users(id)` | Người tải file lên |
| `album_id` | `UUID` | `NULL REFERENCES albums(id) ON DELETE SET NULL` | Đảm bảo xóa album không xóa bài hát |
| `title` | `VARCHAR(200)` | `NOT NULL` | Tên bài hát |
| `artist` | `VARCHAR(200)` | `NOT NULL DEFAULT 'Unknown Artist'` | Nghệ sĩ |
| `duration` | `INTEGER` | `NOT NULL DEFAULT 0` | Thời lượng (giây) |
| `format` | `ENUM('MP3','WAV','FLAC','M4A')` | `NOT NULL` | Định dạng đã xác thực bằng nội dung file |
| `original_filename` | `VARCHAR(255)` | `NOT NULL` | Tên file gốc khi upload (chỉ để hiển thị) |
| `storage_key` | `VARCHAR(255)` | `NOT NULL UNIQUE` | Tên file **UUID** lưu trong `storage/music/` |
| `file_size` | `BIGINT` | `NOT NULL` | Dung lượng (bytes) |
| `sha256_hash` | `CHAR(64)` | `NOT NULL` | Checksum SHA-256 phát hiện file trùng lặp |
| `embedded_cover_path` | `TEXT` | `NULL` | Đường dẫn trong `storage/covers/embedded/` |
| `manual_cover_path` | `TEXT` | `NULL` | Đường dẫn trong `storage/covers/manual/` (ưu tiên hiển thị) |
| `is_deleted` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Xóa mềm (chuyển vào Thùng rác Admin) |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` | Thời điểm xóa mềm |
| `added_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm thêm |

## 5. Bảng `user_song_states` (Không gian độc lập từng User)

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `user_id` | `UUID` | `REFERENCES users(id) ON DELETE CASCADE` | Người dùng |
| `song_id` | `UUID` | `REFERENCES songs(id) ON DELETE CASCADE` | Bài hát |
| `custom_album_id` | `UUID` | `NULL REFERENCES albums(id) ON DELETE SET NULL` | Album riêng của user |
| `is_liked` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Đánh dấu yêu thích |
| `is_hidden` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Ẩn bài hát riêng trong tài khoản user |
| `hidden_at` | `TIMESTAMPTZ` | `NULL` | Thời điểm ẩn |
| `play_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Số lượt phát của user |
| `last_played_at` | `TIMESTAMPTZ` | `NULL` | Lần phát gần nhất của user |

*Primary Key kép:* `(user_id, song_id)`.

## 6. Bảng `share_links` (Chia sẻ cho Guest)

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY` | Định danh link chia sẻ |
| `token` | `VARCHAR(64)` | `NOT NULL UNIQUE` | Token ngẫu nhiên khó đoán (URL `/share/:token`) |
| `created_by` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Người tạo link |
| `target_type` | `ENUM('SONG','ALBUM')` | `NOT NULL` | Đối tượng chia sẻ |
| `song_id` | `UUID` | `NULL REFERENCES songs(id) ON DELETE CASCADE` | Bài hát được chia sẻ |
| `album_id` | `UUID` | `NULL REFERENCES albums(id) ON DELETE CASCADE` | Album được chia sẻ |
| `expires_at` | `TIMESTAMPTZ` | `NULL` | Thời điểm hết hạn (`NULL` = không giới hạn cho tới khi thu hồi) |
| `revoked_at` | `TIMESTAMPTZ` | `NULL` | Thời điểm thu hồi link |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm tạo |

## 7. Cấu trúc lưu trữ trên Block Volume (Cloud Server)

```text
/var/lib/my-music/storage/   (mount từ Block Volume)
├── music/                   # File nhạc đặt tên theo <uuid>.<ext> (KHÔNG public trực tiếp)
├── covers/
│   ├── embedded/            # Ảnh bìa trích xuất tự động từ metadata file nhạc
│   └── manual/              # Ảnh bìa do người dùng tải lên (ưu tiên hiển thị)
├── temp/                    # File tạm trong quá trình upload (tự dọn khi lỗi)
├── quarantine/              # File nghi ngờ sai định dạng / lỗi kiểm tra nội dung
└── trash/                   # File đang ở trạng thái chờ Admin xóa vĩnh viễn
```
