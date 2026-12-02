# Test Cases — Phase 1 (UI Foundation)

| ID | Hạng mục | Bước thực hiện | Kết quả mong đợi | Trạng thái |
| --- | --- | --- | --- | --- |
| TC-01 | TypeScript & Build | Chạy `npm run build` (`tsc && vite build`) trong `client/` | Exit code 0, tạo bundle `dist/` không có lỗi TS | **PASS** |
| TC-02 | Home Page | Mở `http://localhost:5173/` ở `1440x900` | Hiển thị Welcome, Quick Play, Featured Albums, Recently Played, Recently Added | **PASS** |
| TC-03 | Music Player (Mô phỏng) | Nhấn Play, chờ 2 giây, nhấn Next, bật Shuffle, bật Repeat, mở Queue | Thời gian chạy `0:00 -> 0:02`, chuyển bài tiếp theo, trạng thái active xanh `#1DB954`, mở/đóng Queue mượt | **PASS** |
| TC-04 | Songs Library | Vào Bài hát, tìm kiếm, sắp xếp, mở Modal Sửa bài hát, mở Modal Xác nhận xóa và Hủy | Lọc/sắp xếp đúng, modal mở/đóng chuẩn, hủy xóa giữ nguyên 22 bài | **PASS** |
| TC-05 | Create Album | Vào Album -> Tạo album mới -> Nhập tên -> Lưu | Tạo album mới, hiện Toast, cập nhật danh sách album (`6 -> 7`) | **PASS** |
| TC-06 | Album Detail | Nhấn vào album `Midnight Drive` | Hiển thị ảnh bìa lớn, mô tả, số bài, Play Album, Shuffle Album, danh sách 4 bài hát | **PASS** |
| TC-07 | Upload UI & Duplicate Warning | Vào Tải nhạc lên -> Thêm 3 file mẫu -> Nhấn Tải lên (Mô phỏng) | Hiện cảnh báo trùng trên `01_Neon_Boulevard.flac`, mô phỏng 2 file hợp lệ đạt 100%, tổng bài hát tăng `22 -> 24` | **PASS** |
| TC-08 | Settings Page | Vào Cài đặt | Hiển thị Appearance, Playback Settings, Storage Information (`411.1 MB`), Server Information (`Phase 1 · Mock Data`) | **PASS** |
| TC-09 | Responsive Desktop & Tablet | Kiểm tra tại `1440x900`, `1024x768`, `768x1024` | `1440px`/`1024px`: Sidebar đầy đủ (`252px`); `768px`: Sidebar thu gọn (`76px`); 0 tràn ngang | **PASS** |
| TC-10 | Responsive Mobile | Kiểm tra tại `390x844` và `360x800`, nhấn mở Mini Player | Hiển thị Bottom Nav (`60px`) + Mini Player; nhấn mở Full-screen Mobile Player và đóng lại trơn tru; 0 tràn ngang | **PASS** |
| TC-11 | Console & Images | Kiểm tra console log và thẻ `<img>` hiển thị | 0 console errors, 0 failed requests, tất cả ảnh bìa hiển thị đầy đủ | **PASS** |
| TC-12 | Login & RBAC (`user` vs `admin`) | Đăng nhập `user/user123`, kiểm tra không thấy Admin; đăng nhập `admin/admin123`, kiểm tra thấy Admin | `user` có 0 nút Admin; `admin` truy cập trực tiếp trang Quản trị | **PASS** |
| TC-13 | Soft Delete & Admin Restore/Permanent Delete | `user` ẩn 1 bài -> `admin` kiểm tra Thùng rác -> Khôi phục & Xóa vĩnh viễn | `user` chỉ ẩn bài; `admin` khôi phục hoặc xóa hoàn toàn thành công | **PASS** |
| TC-14 | Admin-Only Account Provisioning | Kiểm tra LoginPage không có nút đăng ký; Admin cấp tài khoản `khanhlinh/1234` -> đăng nhập thành công | Không có tự đăng ký; tài khoản mới đăng nhập độc lập, 0 nút Admin | **PASS** |
| TC-15 | Spotify-Style Profile & Personalization | Mở Menu Avatar -> Hồ sơ -> Chỉnh sửa tên & màu chủ đạo -> Kiểm tra Desktop & Mobile `390px` | Hero gradient, tên hiển thị, màu chủ đạo cập nhật tức thì; 0 tràn ngang | **PASS** |
| TC-16 | Cloud Auth, Session Cookie & CSRF *(Phase 2)* | Kiểm tra login Argon2id, HttpOnly cookie, chặn request thiếu CSRF token, expired session, logout | Phản hồi 401/403 đúng quy tắc bảo mật; session hủy sạch khi logout/hết hạn (`tests/api.test.ts`) | **PASS** |
| TC-16B | RBAC, Ownership & CRUD Albums/Songs *(Phase 2)* | Kiểm tra Admin/Member RBAC, chặn sửa/xem tài nguyên user khác, xóa album giữ bài hát, soft/permanent delete | `10/10` integration tests PASS trên PostgreSQL thật + `6/6` E2E browser checks PASS | **PASS** |
| TC-17 | Upload Magic Bytes, Metadata, Artwork, UUID & SHA-256 *(Phase 3)* | Upload MP3/WAV/FLAC/M4A thật, batch upload, file giả đuôi `.mp3`, file trùng SHA-256, cover thủ công/nhúng, soft-delete -> trash -> restore -> permanent delete | `16/16` automated integration tests PASS (`api.test.ts` + `phase3.upload.test.ts`) + `5/5` E2E browser upload tests PASS | **PASS** |
| TC-18 | Authenticated HTTP Range Streaming & Real Player *(Phase 4)* | `GET /api/songs/:id/stream` (200, 206 bounded/open/suffix, 416 invalid, 401/403/404), phát nhạc FLAC thật, Seek, Speed `1.25x`, Queue Reorder, Background Playback khi chuyển trang | `20/20` automated backend tests PASS + Browser E2E FLAC HTTP `206` streaming & Mobile `390x844` PASS (0 lỗi console) | **PASS** |
| TC-18B | Guest Share Link *(Phase 5)* | Mở `/share/:token` khi còn hạn vs đã thu hồi | Trả metadata/stream đúng phạm vi; thu hồi link lập tức chặn phát (`403/404`) | **PLANNED** |
| TC-19 | Cloud-Only Uptime & Backup/Restore *(Phase 6)* | Tắt PC cá nhân, truy cập qua HTTPS DuckDNS; chạy backup & restore thử nghiệm | Hệ thống chạy độc lập 100% trên cloud; restore toàn vẹn DB & file nhạc | **PLANNED** |
