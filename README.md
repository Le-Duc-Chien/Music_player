# My Music — Personal Cloud Music Player

Website nghe nhạc cá nhân & nhóm nhỏ vận hành **100% trên Cloud** (mục tiêu chi phí **0 USD/tháng**, Strict Free-Tier), giao diện Dark Mode lấy cảm hứng từ Spotify.

> **Trạng thái hiện tại:**
> - **Đã hoàn thành:** **Phase 1 (UI Foundation)**, **Phase 2 (Backend Express + PostgreSQL + Prisma + Auth/RBAC)**, **Phase 3 (Real Upload + Metadata + Artwork + SHA-256 + Cloud-Ready Storage)**, **Phase 4 (Authenticated HTTP Range 206 Audio Streaming + Real HTML5 Music Player + Queue Management)** & **Phase 5 (Playlists, Persistent Favorites, Listening History & Music Sharing + Shared Library / Admin-Only Upload)**.
> - **Chưa triển khai (Chờ phê duyệt):** Phase 6 (Docker Compose + Caddy + DuckDNS + Let's Encrypt trên Oracle Cloud Always Free & Backup Scripts).

## Tính năng đã hoàn thành (Phase 1 — Mock UI)

- **Design System Spotify-inspired Dark Mode:** `#121212`, `#000000`, `#181818`, `#242424`, `#1DB954` + màu chủ đạo cá nhân (`--user-accent`).
- **Responsive toàn diện:** Desktop (`1440px`, `1024px`), Tablet (`768px`), Mobile (`390px`, `360px`) với 0 lỗi tràn ngang.
- **Trang chủ, Tìm kiếm, Bài hát, Album & Chi tiết Album:** Đầy đủ lọc, sắp xếp, yêu thích (Heart), CRUD modal và xác nhận xóa.
- **Upload UI (Mô phỏng Phase 1):** Kéo & thả nhiều file (`MP3`, `WAV`, `FLAC`, `M4A`), cảnh báo trùng, chỉnh sửa từng bài, tạo album nhanh, tải ảnh bìa thủ công ưu tiên hơn ảnh nhúng.
- **Music Player (Mô phỏng Phase 1):** Play/Pause, Next/Previous, Shuffle, Repeat, Seek, Volume/Mute, Queue Drawer, Mobile Mini Player & Full-screen Player.
- **Đăng nhập, Hồ sơ chuẩn Spotify & Quản trị Admin:** Không cho tự đăng ký — chỉ Admin cấp/thu hồi tài khoản; mỗi user có không gian độc lập (hồ sơ, ảnh đại diện tròn, màu chủ đạo, album, yêu thích, lịch sử nghe); user xóa bài chỉ ẩn đi, chỉ Admin mới xóa vĩnh viễn.

## Kiến trúc Cloud-Only 0 USD (Kế hoạch Phase 2–6)

- **Cloud Server:** Oracle Cloud Always Free — `VM.Standard.A1.Flex` (Ampere A1 ARM64, Ubuntu 24.04 ARM64, cấu hình tham chiếu `1 OCPU`, `6 GB RAM`, nằm trong hạn mức Always Free).
- **Database:** PostgreSQL chạy trên cùng cloud server + Prisma ORM (chỉ lưu metadata, không lưu binary nhạc).
- **Storage:** Block Volume của cloud server (`storage/music`, `covers/embedded`, `covers/manual`, `temp`, `quarantine`, `trash`), không public trực tiếp file nhạc riêng tư.
- **Reverse Proxy & HTTPS:** Docker Compose + Caddy + DuckDNS + Let's Encrypt.
- **Bảo mật:** Argon2id, HttpOnly + Secure Cookie Session, CSRF protection, Rate limiting, Authenticated HTTP Range Streaming (`206 Partial Content`), Link chia sẻ Guest có hạn/thu hồi.

## Chiến lược Backup & Restore (0 USD — Kế hoạch Phase 5–6)

1. **Dữ liệu vận hành chính:** Chạy trên Block Volume của Cloud Server (PostgreSQL volume + `storage/`).
2. **Backup Cloud độc lập miễn phí:** Sử dụng **Oracle Cloud Always Free Object Storage (20 GB)** để lưu định kỳ bản dump PostgreSQL (`pg_dump`) + ảnh bìa + bản sao file nhạc (phù hợp ~200 bài MP3/M4A ~1–2 GB hoặc FLAC ~6–8 GB; nếu vượt quá 20 GB do file WAV không nén, chỉ backup DB + covers lên Object Storage và kết hợp sao lưu tùy chọn).
3. **Sao lưu tùy chọn về thiết bị cá nhân:** Kéo bản backup về PC qua `rclone` / `rsync` (chỉ là lựa chọn dự phòng bổ sung, **không** phải điều kiện để hệ thống vận hành).

### Quy trình Backup & Restore chuẩn (áp dụng từ Phase 5–6)
```bash
# 1. Backup PostgreSQL (chạy trên Cloud Server)
docker compose exec -T postgres pg_dump -U mymusic -Fc mymusic > backup_db_$(date +%F).dump

# 2. Backup Storage (nhạc & ảnh bìa)
tar -czf backup_storage_$(date +%F).tar.gz /var/lib/my-music/storage/music /var/lib/my-music/storage/covers

# 3. Restore PostgreSQL
docker compose exec -T postgres pg_restore -U mymusic -d mymusic --clean --if-exists < backup_db_YYYY-MM-DD.dump

# 4. Restore Storage & kiểm tra tính toàn vẹn
tar -xzf backup_storage_YYYY-MM-DD.tar.gz -C /
# Đối chiếu số bản ghi bảng songs với số file thực tế trong storage/music/ và kiểm tra SHA-256
```

## Chạy phát triển cục bộ (Phase 2 — Frontend + Backend + PostgreSQL)

```bash
# Terminal 1: Khởi chạy PostgreSQL cục bộ (UTF-8, port 5433)
cd server
npm install
npm run db:local

# Terminal 2: Chạy migration, seed dữ liệu mẫu và khởi chạy Backend API (port 3001)
cd server
npx prisma migrate deploy
npm run db:seed
npm run dev

# Terminal 3: Khởi chạy Frontend (port 5173, tự động proxy /api -> 3001)
cd client
npm install
npm run dev
```

### Chạy Automated Tests & Build

```bash
# Backend integration tests (Vitest + Supertest)
cd server && npm test && npm run build

# Frontend production build
cd client && npm run build
```

Tài liệu Postman collection cho Phase 2 nằm tại [docs/postman_collection.json](docs/postman_collection.json).

## Triển khai Production (Oracle Cloud Always Free — 0 USD/tháng)

- Hướng dẫn triển khai Docker Compose + Caddy + DuckDNS + Let's Encrypt: [DEPLOYMENT.md](DEPLOYMENT.md) & [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)
- Chính sách bảo mật, Firewall, SSH, CSP, Rate Limit & Đổi mật khẩu Production: [SECURITY.md](SECURITY.md)
- Mẫu biến môi trường Production: [.env.production.example](.env.production.example)
