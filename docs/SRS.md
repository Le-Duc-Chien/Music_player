# Software Requirements Specification (SRS) — My Music

> **Cập nhật kiến trúc (2026-12-01):** Chuyển mục tiêu vận hành từ Local PC / LAN sang **Cloud-Only Runtime (0 USD/tháng, Strict Free-Tier)**. Toàn bộ thành quả Frontend Phase 1 được giữ nguyên.

## 1. Giới thiệu

- **Tên dự án:** My Music (Personal Music Player)
- **Mục đích:** Xây dựng ứng dụng web nghe nhạc cá nhân/nhóm nhỏ vận hành **100% trên Cloud** (truy cập qua Internet từ PC & điện thoại, không phụ thuộc máy tính cá nhân bật 24/24 hay mạng Wi-Fi nội bộ).
- **Mục tiêu chi phí:** **0 USD/tháng** (chỉ sử dụng tài nguyên Free Tier / Always Free, không kích hoạt Pay As You Go).
- **Quy mô mục tiêu:** ~200 bài nhạc (MP3, WAV, FLAC, M4A), nhiều người dùng được cấp quyền, hỗ trợ upload nhiều file, quản lý album/ảnh bìa, phát nhạc và chia sẻ bài hát/album qua link.
- **Đối tượng sử dụng & Phân quyền (RBAC):**
  - **Admin (`admin`):** Chủ sở hữu, quản lý toàn bộ hệ thống, cấp/thu hồi tài khoản (ưu tiên cấp tài khoản / lời mời, không đăng ký tự do), xem trang Quản trị, khôi phục bài hát đã ẩn và **xóa hoàn toàn** file nhạc gốc.
  - **Member (`user` / `member`):** Người dùng được Admin cấp quyền; sở hữu không gian độc lập (hồ sơ, màu chủ đạo, album, yêu thích, lịch sử nghe); được upload nếu được cấp quyền; xóa bài hát chỉ thực hiện **xóa mềm (ẩn khỏi thư viện)** và **không hiển thị** trang/nút Admin.
  - **Guest (`guest` — *Kế hoạch Phase 2+*):** Truy cập bài hát hoặc album thông qua **link chia sẻ hợp lệ** (có thời hạn hoặc có thể thu hồi); không được truy cập dữ liệu riêng tư khác.

## 2. Công nghệ & Kiến trúc hệ thống

### Đã triển khai (Phase 1 & Phase 2)
- **Frontend (Phase 1 + Phase 2 Integration):** React, Vite, TypeScript (strict), Tailwind CSS v4, Lucide Icons — đã kết nối trực tiếp Backend API qua Vite proxy (`/api`), sử dụng HttpOnly Cookie Session + CSRF (không dùng `localStorage` lưu token).
- **Backend (Phase 2):** Node.js, Express 5, TypeScript (strict), Zod validation, Helmet, CORS allowlist, Rate Limiting, Argon2id password hashing, HttpOnly Cookie Session + CSRF protection, RBAC (`ADMIN` / `MEMBER`).
- **Database (Phase 2):** PostgreSQL + Prisma ORM (`User`, `Album`, `Song`, `Session`), migration `20261201141717_init`, seed dữ liệu mẫu.

### Kế hoạch các giai đoạn sau (Phase 3–6 — Chưa triển khai)
- **Cloud Server:** Oracle Cloud Always Free — Ampere A1 ARM64 (`VM.Standard.A1.Flex`, Ubuntu Server 24.04 ARM64).
- **Storage (Phase 3):** Block Volume của cloud server (`storage/music/`, `storage/covers/embedded/`, `storage/covers/manual/`, `storage/temp/`, `storage/quarantine/`, `storage/trash/`).
- **Audio Streaming & Sharing (Phase 4–5):** HTML5 Audio API, HTTP Range Streaming (`206 Partial Content`), `music-metadata`, Guest Share Links.
- **Deployment & Networking (Phase 6):** Docker, Docker Compose, Caddy, DuckDNS, Let's Encrypt.

## 3. Yêu cầu chức năng & Trạng thái

| Nhóm chức năng | Trạng thái hiện tại | Ghi chú |
| --- | --- | --- |
| Home (Welcome, Quick Play, Featured Albums, Recently Played/Added) | **Đã triển khai (Phase 1 Mock UI)** | Sẽ nối API ở Phase 2 |
| Music Library (Songs, Search, Filter, Sort, Like) | **Đã triển khai (Phase 1 Mock UI)** | Sẽ nối API ở Phase 2 |
| Album Management (CRUD, Cover, Album Detail, Move Song) | **Đã triển khai (Phase 1 Mock UI)** | Sẽ nối API ở Phase 2 |
| Music Upload UI (Multi-file, Drag & Drop, Duplicate Warning, Manual Cover) | **Đã triển khai (Phase 1 Mock UI)** | Lưu file thật + kiểm tra magic bytes/SHA-256 ở Phase 3 |
| Music Player (Play/Pause, Next/Prev, Shuffle, Repeat, Seek, Volume, Queue) | **Đã triển khai (Phase 1 Simulated)** | HTML5 Audio + HTTP Range Streaming ở Phase 4 |
| Auth, Profile chuẩn Spotify & Admin Panel (Soft Delete / Permanent Delete / Cấp tài khoản) | **Đã triển khai (Phase 1 Mock Auth)** | Argon2id + HttpOnly Cookie Session + CSRF ở Phase 2 |
| Sharing (Link chia sẻ bài hát/album cho Guest, có hạn & thu hồi) | **Kế hoạch (Phase 2+)** | Chưa triển khai |
| Cloud Deployment (Docker, Caddy, DuckDNS, Let's Encrypt) & Backup 0 USD | **Kế hoạch (Phase 6)** | Chưa triển khai |

## 4. Business Rules & Yêu cầu bảo mật

1. Một album có thể chứa nhiều bài hát; một bài hát thuộc tối đa một album (được phép chưa có album).
2. Upload nhiều file cho phép chỉnh sửa riêng từng file; ảnh bìa thủ công ưu tiên hơn ảnh nhúng và không phá hủy artwork gốc nhúng trong file.
3. Xóa album không xóa file nhạc; chuyển album không thay đổi file nhạc gốc.
4. Không tin tưởng tên file hay MIME type do client gửi; kiểm tra nội dung file (magic bytes), dùng **UUID** làm tên file lưu trữ, kiểm tra **SHA-256 checksum** chống trùng lặp và có cơ chế `temp/` + `quarantine/` xử lý upload lỗi.
5. **Phân quyền xóa:** Member xóa bài hát chỉ thực hiện **xóa mềm (ẩn khỏi thư viện)**; chỉ Admin mới có quyền khôi phục hoặc xóa hoàn toàn file nhạc gốc.
6. **Bảo mật bắt buộc (Phase 2+):**
   - Hash mật khẩu bằng **Argon2id**.
   - Xác thực bằng **Session** lưu trong DB/server, sử dụng **HttpOnly Cookies** (`Secure` trong production, `SameSite=Lax/Strict`) kết hợp **CSRF protection**.
   - **Rate limit** cho đăng nhập và upload; validate mọi dữ liệu đầu vào.
   - Xác thực quyền truy cập trước khi trả stream file nhạc; không cho đoán đường dẫn vật lý.
   - Không public cổng PostgreSQL ra Internet; không commit `.env`, credentials, nhạc hoặc backup lên GitHub.

## 5. Rủi ro & Giới hạn Free Tier

- Oracle Cloud Always Free yêu cầu xác minh thẻ thanh toán hợp lệ (giữ tạm ~$1 USD và hoàn trả), không kích hoạt Pay As You Go.
- Khu vực Singapore (`ap-singapore-1`) thường xuyên hết tài nguyên (`Out of host capacity`) cho Ampere A1.
- Chính sách thu hồi tài nguyên nhàn rỗi (**Idle Reclamation**): Oracle có thể thu hồi VM Always Free nếu liên tục 7 ngày 95th-percentile CPU < 20%, Network < 20% và RAM < 20% (đối với Ampere A1).
- Free Tier có thể thay đổi chính sách theo nhà cung cấp; mục tiêu là 0 USD/tháng, không cam kết miễn phí vĩnh viễn tuyệt đối.

## 6. Lộ trình triển khai (Đã cập nhật Cloud-Only)

- **Phase 1 (Hoàn thành):** UI Foundation + Mock Data + Responsive + Spotify-style Profile.
- **Phase 2 (Hoàn thành):** Backend Node.js + Express + TypeScript + PostgreSQL + Prisma ORM + Auth (Argon2id, HttpOnly Cookie Session, CSRF, Rate Limit) + RBAC + CRUD Users/Albums/Songs (metadata) + Kết nối Frontend + Automated Tests (`10/10` PASS).
- **Phase 3 (Hoàn thành):** Storage Abstraction Layer (`STORAGE_ROOT`), Upload đa file thực tế (`MP3`, `WAV`, `FLAC`, `M4A`), kiểm tra magic bytes (`file-type`), trích xuất metadata & ảnh bìa nhúng (`music-metadata`), kiểm tra trùng lặp SHA-256, quản lý ảnh bìa thủ công ưu tiên hơn ảnh nhúng, xóa mềm (`music/` → `trash/`), khôi phục & xóa vĩnh viễn an toàn + Kết nối `UploadPage.tsx` (`16/16` tests PASS, `5/5` E2E PASS).
- **Phase 4 (Hoàn thành):** Authenticated HTTP Range Audio Streaming (`GET /api/songs/:id/stream` — `200`/`206`/`416`, không buffer RAM, tự động đóng stream khi ngắt kết nối), Single-instance HTML5 Audio Engine (`audioEngine.ts`), Playback Speed (`0.5x–1.5x`), Queue Management (Play Next, Reorder, Clear, Shuffle bảo toàn bài đang phát, Repeat OFF/ONE/ALL), Background Playback xuyên suốt điều hướng, và cập nhật `playCount`/`lastPlayedAt` theo ngưỡng nghe (`POST /api/songs/:id/play`) (`20/20` backend tests PASS, Browser E2E FLAC `206` PASS).
- **Phase 5 (Hoàn thành):** Playlist Management (CRUD, thêm/xóa bài hát chống trùng, kéo thả & nút sắp xếp thứ tự, phát playlist/thêm vào queue, xóa playlist giữ nguyên bài hát), Favorites bền vững trên PostgreSQL (cô lập theo từng tài khoản, chống trùng), Listening History bền vững (ngưỡng 30s hoặc 50% bài ngắn, chống ghi trùng cooldown 60s, xóa từng dòng/xóa toàn bộ, cô lập theo tài khoản), và Music Sharing có chủ đích (chia sẻ bài hát/playlist qua token ngẫu nhiên, trang Guest `/share/:token` chỉ đọc hỗ trợ HTTP Range `206`, đặt hạn, bật/tắt, thu hồi `410 Gone`, chống IDOR). (`24/24` automated tests PASS, Browser E2E PASS).
- **Phase 6 (Tiếp theo — chờ phê duyệt):** Docker Compose + Caddy + DuckDNS + Let's Encrypt trên Oracle Cloud Always Free, Backup/Restore 0 USD & Kiểm thử toàn diện.
