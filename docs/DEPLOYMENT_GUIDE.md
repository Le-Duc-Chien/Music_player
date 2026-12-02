# MY MUSIC — PHASE 6: CLOUD DEPLOYMENT & INFRASTRUCTURE GUIDE (OCI ALWAYS FREE — 0 USD/MONTH)

> **CẢNH BÁO CHI PHÍ (COST PROTECTION):**
> Tình trạng miễn phí Always Free của Oracle Cloud Infrastructure (OCI) phụ thuộc vào từng region, quota tài khoản và điều khoản hiện hành của Oracle. **TUYỆT ĐỐI kiểm tra nhãn "Always Free-eligible" trực tiếp trên OCI Console trước khi bấm Create** và **KHÔNG nâng cấp tài khoản sang Pay As You Go (PAYG)** nếu không chủ đích chấp nhận chi phí.

---

## 1. Kiến trúc Cloud Production

```text
Internet (HTTPS 443 / HTTP 80)
  │
  ▼
Oracle Cloud Always Free VM (Ubuntu 24.04 LTS — ARM64 Ampere A1 hoặc AMD64 Micro)
  │
  ├── Docker Container: mymusic-caddy (Caddy 2.9.1 — non-root uid 1000, read_only, cap_drop ALL + NET_BIND_SERVICE)
  │     ├── Ports public: 80, 443 (TCP/UDP) — Automatic HTTPS Let's Encrypt
  │     ├── Phục vụ React SPA (/srv/www) + hỗ trợ client routing /share/:token
  │     ├── Access log tự động redact token trên /api/shares/* và /share/*
  │     └── Reverse proxy /api/* -> backend:3001 (512MB chỉ cho upload, 4MB cho API thường, flush_interval -1 cho Range 206)
  │
  ├── Docker Job (one-shot): mymusic-migrate (target: migrator, locked Prisma CLI)
  │     └── Chạy `./node_modules/.bin/prisma migrate deploy` bằng role DDL `mymusic` (KHÔNG dùng `npx` runtime)
  │
  ├── Docker Container: mymusic-backend (Node.js 22.14 Alpine — non-root uid 1001, read_only, cap_drop ALL)
  │     ├── Internal network only (KHÔNG public port 3001)
  │     ├── Kết nối PostgreSQL bằng role ít quyền nhất `mymusic_app` (DML-only, KHÔNG SUPERUSER)
  │     ├── Bắt buộc `MFA_ENCRYPTION_KEY` (>= 32 ký tự) & `ADMIN_REQUIRE_MFA=true`
  │     └── Bind-mount Cloud Block Volume: /srv/mymusic/storage
  │
  ├── Docker Container: mymusic-postgres (PostgreSQL 17.4 Alpine, cap_drop ALL + minimal caps)
  │     ├── Internal network only (KHÔNG public port 5432)
  │     ├── Init script `deploy/postgres-init/01-create-app-role.sh` tạo role `mymusic_app`
  │     └── Persistent Docker Volume: mymusic_pgdata
  │
  └── OCI Cloud Block Volume (mounted at /srv/mymusic/storage)
        ├── music/            (FLAC, MP3, WAV, M4A — tên file UUID)
        ├── covers/embedded/  (Ảnh bìa trích xuất từ file nhạc)
        ├── covers/manual/    (Ảnh bìa người dùng tải lên)
        ├── temp/             (Upload tạm)
        ├── quarantine/       (File không hợp lệ)
        └── trash/            (Thùng rác mềm)
```

---

## 2. Kiểm tra Bảo vệ Chi phí (Cost Protection Audit)

Trước khi cấp phát bất kỳ tài nguyên nào trên OCI Console, xác minh toàn bộ danh sách sau:

| Tài nguyên | Cấu hình khuyến nghị | Hạn mức Always Free tham khảo (cần xác minh trên Console) | Rủi ro tính phí cần tránh |
| :--- | :--- | :--- | :--- |
| **Compute VM** | `VM.Standard.A1.Flex` (1–2 OCPU, 6–12 GB RAM) hoặc `VM.Standard.E2.1.Micro` (1/8 OCPU, 1 GB RAM) | Tối đa 4 OCPU + 24 GB RAM tổng A1.Flex (hoặc 2 Micro) | Chọn shape ngoài danh sách Always Free; vượt tổng 4 OCPU / 24 GB RAM |
| **Boot + Block Volume** | Boot Volume 50 GB + 1 Block Volume 50–100 GB | Tổng tối đa **200 GB** (Boot + Block Volume cộng lại) | Vượt 200 GB tổng dung lượng; bật **Volume Performance > Balanced / Higher Performance** (vượt 10 VPUs); bật **Auto-Tune** |
| **Volume Backups** | Dùng script `scripts/backup.sh` (`pg_dump`) tự động | Giới hạn 5 Volume Backups (tính trong hạn mức) | Bật Scheduled OCI Volume Backup Policy tự động sinh phí lưu trữ |
| **Public IP** | 1 Ephemeral Public IPv4 (hoặc 1 Reserved IPv4 gắn vào VM đang chạy) | Miễn phí khi gắn với VM Always Free | Tạo Reserved IPv4 để không gắn vào VM; tạo thêm Load Balancer trả phí |
| **Outbound Traffic** | ~200 bài nhạc cho nhóm nhỏ | 10 TB / tháng outbound | Vượt 10 TB/tháng (rất khó xảy ra với ứng dụng cá nhân) |
| **Domain & HTTPS** | DuckDNS (`*.duckdns.org`) + Let's Encrypt (tích hợp trong Caddy) | **0 USD/tháng** | Mua domain trả phí hoặc dùng Paid CDN/WAF |

> **Lưu ý vùng triển khai (Regional Availability):** Shape `VM.Standard.A1.Flex` thường hay báo `"Out of host capacity"` tại một số Availability Domain. Nếu gặp tình trạng này, có thể thử chọn Availability Domain khác trong cùng Home Region hoặc tạm dùng `VM.Standard.E2.1.Micro` (cần tạo swap 2 GB).

---

## 3. Quy trình 17 bước triển khai trên Oracle Cloud VM

> Thực hiện trực tiếp trên **OCI Console** và qua **SSH** vào VM của bạn (không chia sẻ private key hay mật khẩu lên chat).

### Bước 1 — Tạo Cloud VM (OCI Console)
1. Vào **Compute → Instances → Create Instance**.
2. Chọn OS: **Ubuntu 24.04 Minimal / Standard**.
3. Chọn Shape có nhãn **Always Free-eligible** (`VM.Standard.A1.Flex` 2 OCPU / 12 GB RAM hoặc `VM.Standard.E2.1.Micro`).
4. Gán **Public IPv4 address** và tải xuống / dán SSH Public Key của bạn.
5. Xác nhận Boot Volume là **50 GB** (Always Free). Bấm **Create**.

### Bước 2 — Tạo & Gắn Cloud Block Volume (OCI Console)
1. Vào **Storage → Block Volumes → Create Block Volume**.
2. Đặt kích thước **100 GB** (tổng Boot 50 GB + Block 100 GB = 150 GB ≤ 200 GB Always Free), Performance = **Balanced (10 VPUs)**, **KHÔNG** bật Backup Policy tự động.
3. Vào trang Instance vừa tạo → **Attached Block Volumes → Attach Block Volume** (chế độ **Paravirtualized**, Read/Write).

### Bước 3 — Cấu hình Hệ điều hành (SSH vào VM)
```bash
ssh ubuntu@<PUBLIC_IP>
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl git ufw
```

### Bước 4 — Cài đặt Docker & Docker Compose Plugin
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker
docker --version && docker compose version
```

### Bước 5 — Cấu hình Firewall (OCI Security List + Ubuntu)
1. **Trên OCI Console (VCN → Subnet → Security List → Ingress Rules):**
   - Mở TCP `22` (SSH — nên giới hạn IP của bạn nếu cố định).
   - Mở TCP `80` (HTTP — cho ACME HTTP-01 challenge & redirect HTTPS).
   - Mở TCP `443` & UDP `443` (HTTPS / HTTP3).
   - **KHÔNG** mở port `5432` (PostgreSQL) hay `3001` (Backend).
2. **Trên Ubuntu VM (iptables / UFW):**
```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw enable
sudo ufw status
```
*(Nếu Ubuntu OCI dùng `iptables-persistent` mặc định chặn port 80/443, đảm bảo rule ACCEPT cho port 80, 443 đứng trước rule `REJECT` trong `sudo iptables -L INPUT --line-numbers`.)*

### Bước 6 — Mount Cloud Block Volume bền vững (`/srv/mymusic/storage`)
1. Clone mã nguồn:
```bash
sudo mkdir -p /srv/mymusic && sudo chown "$USER:$USER" /srv/mymusic
git clone https://github.com/Le-Duc-Chien/Music_player.git /srv/mymusic/app
cd /srv/mymusic/app
```
2. Xác định tên thiết bị Block Volume (thường là `/dev/sdb`):
```bash
lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,TYPE
```
3. Chạy script mount an toàn (tự kiểm tra dữ liệu cũ, ghi UUID vào `/etc/fstab`, phân quyền `1001:1001` cho container non-root):
```bash
sudo bash scripts/setup-block-volume.sh /dev/sdb /srv/mymusic/storage
```

### Bước 7 — Tạo cấu hình `.env.production`
```bash
cp .env.production.example .env.production
chmod 600 .env.production
```
Sinh mật khẩu PostgreSQL mạnh:
```bash
openssl rand -hex 24
```
Mở `.env.production` bằng `nano .env.production` và điền:
- `APP_DOMAIN=your-subdomain.duckdns.org` (trỏ bản ghi A trên DuckDNS về `<PUBLIC_IP>` của VM).
- `ACME_EMAIL=your-email@example.com`
- `CORS_ORIGINS=https://your-subdomain.duckdns.org`
- `POSTGRES_PASSWORD=<mật khẩu vừa sinh>`
- `COOKIE_SECURE=true`
- `HOST_STORAGE_PATH=/srv/mymusic/storage`

### Bước 8–11 — Triển khai PostgreSQL, Migrations, Backend, Frontend & Caddy
Chạy 1 lệnh duy nhất qua script kiểm tra an toàn:
```bash
bash scripts/deploy.sh
```
Script này sẽ tự động:
1. Kiểm tra `.env.production` không còn `CHANGE_ME`.
2. Kiểm tra `/srv/mymusic/storage` thực sự là mountpoint của Block Volume.
3. Build multi-stage image cho `backend` và `caddy` (React SPA).
4. Khởi chạy `postgres` → chờ `healthy` → khởi chạy `backend` (tự chạy `npx prisma migrate deploy` không xóa dữ liệu) → khởi chạy `caddy` (tự xin chứng chỉ SSL Let's Encrypt).

### Tạo tài khoản Admin đầu tiên trên Production
Không chạy seed tự động trên production. Khi triển khai lần đầu với database trống, tạo tài khoản Admin (hoặc migrate database từ local lên):
```bash
# Cách A: Chỉ tạo tài khoản ban đầu (KHÔNG tạo bài hát/album fake)
docker exec mymusic-backend npx tsx prisma/seed.ts
# Sau đó đăng nhập ngay bằng admin / admin123 và ĐỔI MẬT KHẨU MẠNH ngay trong trang Profile/Admin!
```
*(Cách B: Nếu muốn đưa toàn bộ database & 10 bài FLAC Bức Tường từ máy local lên Cloud: dump DB local bằng `pg_dump -Fc`, copy `.dump` + thư mục `server/storage/` lên VM bằng `scp`/`rsync`, rồi chạy `bash scripts/restore.sh <file.dump> --confirm`.)*

### Thiết lập Backup Tự động 0 USD (Cron hàng ngày lúc 03:00 sáng)
```bash
(crontab -l 2>/dev/null; echo "0 3 * * * /srv/mymusic/app/scripts/backup.sh >> /var/log/mymusic-backup.log 2>&1") | crontab -
```

---

## 4. Checklist Kiểm thử Sau Triển khai (Bước 12–17)

- [ ] **Health Check:** `curl -s https://<APP_DOMAIN>/api/health` trả `200 OK` với `"database":"ok","storage":"ok"`.
- [ ] **HTTPS & Security Headers:** Truy cập `https://<APP_DOMAIN>` hiển thị khóa SSL hợp lệ (Let's Encrypt), tự chuyển hướng HTTP → HTTPS.
- [ ] **Auth & RBAC:** Đăng nhập/đăng xuất hoạt động với `HttpOnly; Secure` cookie; Member không thấy nút Upload/Admin (`403`).
- [ ] **Upload & Persistence:** Admin upload bài hát mới → kiểm tra file nằm trong `/srv/mymusic/storage/music/` trên Host (không nằm trong container layer).
- [ ] **HTTP Range Streaming:** Phát nhạc & tua (seek) trả HTTP `206 Partial Content`.
- [ ] **Playlist, Favorites, History & Guest Share:** Tạo playlist, thêm yêu thích, nghe >30s ghi nhận lịch sử, mở link `/share/<token>` ở trình duyệt ẩn danh (không cần đăng nhập) phát nhạc mượt.
- [ ] **Container Restart:** `docker compose --env-file .env.production restart` → dữ liệu DB và file nhạc vẫn nguyên vẹn.
- [ ] **VM Reboot:** `sudo reboot` → sau khi khởi động lại, `df -h /srv/mymusic/storage` vẫn tự mount và web tự hoạt động lại.
- [ ] **Backup & Restore:** Chạy `bash scripts/backup.sh` tạo file `.dump` > 0 bytes; kiểm tra `docker exec -i mymusic-postgres pg_restore --list < <file.dump>`.
- [ ] **Độc lập hoàn toàn với PC cá nhân:** Tắt hẳn máy tính cá nhân và truy cập `https://<APP_DOMAIN>` từ điện thoại bằng 4G/5G để xác nhận ứng dụng hoạt động 24/7 trên Cloud.
