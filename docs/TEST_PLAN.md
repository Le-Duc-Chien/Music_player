# Test Plan — My Music

## 1. Phạm vi kiểm thử Phase 1

- **Build & TypeScript:** Kiểm tra `tsc` strict mode và `vite build`.
- **UI & Functional Interactions (Mock Data):** Điều hướng các trang, tìm kiếm, lọc, sắp xếp, tạo/sửa/xóa Album, sửa/xóa Bài hát, Upload UI (thêm file mẫu, cảnh báo trùng, chỉnh sửa từng file, mô phỏng tiến trình), trình phát nhạc mô phỏng (Play/Pause, Next/Prev, Shuffle, Repeat, Seek, Volume, Queue).
- **Responsive Design:** Kiểm thử trực tiếp trên trình duyệt tại 5 kích thước bắt buộc: `1440px`, `1024px`, `768px`, `390px`, `360px`.
- **Visual Integrity:** Kiểm tra lỗi console, lỗi mạng, ảnh lỗi (`naturalWidth === 0`), tràn ngang (`scrollWidth > innerWidth`) và nội dung bị che khuất.

## 2. Môi trường kiểm thử

- OS: Windows
- Runtime: Node.js v24.14.1, Vite v8.4.0, React 19, TypeScript 7, Tailwind CSS v4.
- Dev Server: `http://localhost:5173/`

## 3. Tiêu chí nghiệm thu Phase 1

- Build production thành công, 0 lỗi TypeScript.
- 0 lỗi console, 0 ảnh hiển thị lỗi.
- 0 lỗi tràn ngang trên cả 5 viewport (`1440px`, `1024px`, `768px`, `390px`, `360px`).
- Toàn bộ modal CRUD, Upload UI mô phỏng, Music Player mô phỏng, Login/RBAC, Profile chuẩn Spotify và Admin Panel hoạt động chính xác theo Business Rules.

## 4. Phạm vi kiểm thử Cloud-Only & Security (Kế hoạch Phase 2–6 — Chưa triển khai)

- **Authentication & Security:** Kiểm tra Argon2id password hash, HttpOnly + Secure cookie session, CSRF token enforcement, Rate limiting trên `/auth/login` và `/upload`, chặn truy cập trái phép API Admin/Member.
- **Upload & Storage Safety:** Kiểm tra chặn file giả mạo MIME type (magic bytes check), đặt tên UUID, cảnh báo trùng SHA-256, dọn file `temp/` khi upload lỗi, giữ nguyên artwork nhúng khi có ảnh bìa thủ công.
- **Authenticated Streaming & Sharing:** Kiểm tra HTTP Range (`206 Partial Content`) để tua nhạc, chặn đoán đường dẫn vật lý, kiểm tra Guest share link hợp lệ / hết hạn / đã thu hồi.
- **Phase 5 — Playlists, Favorites, Listening History & Music Sharing (Đã triển khai & kiểm thử):**
  - Automated Integration Tests (`server/tests/phase5.features.test.ts`, Vitest + Supertest trên PostgreSQL thật): CRUD Playlist, chặn thêm trùng (`409`), sắp xếp thứ tự, xóa Playlist giữ nguyên Song, chặn user khác truy cập Playlist riêng tư (`403`); Favorites thêm/xóa/chống trùng/bền vững sau đăng xuất & đăng nhập lại/cô lập giữa các user; Listening History ngưỡng `30s`/`50%`, chống trùng cooldown `60s`, xóa 1 dòng/xóa toàn bộ, cô lập giữa các user; Music Sharing tạo/bật-tắt/thu hồi/hết hạn (`410 Gone`), streaming `206` công khai và chống IDOR (`403`).
  - Browser E2E Verification (`http://localhost:5173/`): Desktop `1440x900` & Mobile `390x844`, kiểm thử thực tế luồng tạo Playlist, thêm nhạc từ TIX3, reorder, thả tim Favorites, Lịch sử nghe và mở link chia sẻ công khai `/share/:token` phát FLAC `206`.
- **Cloud Runtime & Backup Integrity (Phase 6 — Chưa triển khai):** Kiểm tra hoạt động 100% trên Cloud (khi tắt PC cá nhân), HTTPS qua Caddy + DuckDNS + Let's Encrypt, và kiểm thử quy trình Backup + Restore PostgreSQL & file nhạc.
