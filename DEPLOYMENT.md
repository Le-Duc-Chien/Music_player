# My Music — Cloud Deployment, Domain & HTTPS Operations Guide

Tài liệu triển khai đầy đủ cho **Oracle Cloud Always Free (0 USD/tháng)** bao gồm:
- Chi tiết 17 bước cấp phát & triển khai: xem [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md).
- Chính sách bảo mật & hardening: xem [SECURITY.md](SECURITY.md).

---

## 1. Cấu hình Domain miễn phí (DuckDNS — 0 USD, Cloud-Only)
1. Đăng ký miễn phí tại [duckdns.org](https://www.duckdns.org) và chọn subdomain của riêng bạn (ví dụ: `ten-cua-ban.duckdns.org`).
2. Điền vào `.env.production` trên Cloud VM:
   ```dotenv
   APP_DOMAIN=ten-cua-ban.duckdns.org
   ACME_EMAIL=email-cua-ban@example.com
   CORS_ORIGINS=https://ten-cua-ban.duckdns.org
   COOKIE_SECURE=true
   DUCKDNS_SUBDOMAIN=ten-cua-ban
   DUCKDNS_TOKEN=<token-duckdns-cua-ban>
   ```
3. Cài cron cập nhật DNS **trực tiếp trên Cloud VM** (không phụ thuộc máy tính cá nhân):
   ```bash
   (crontab -l 2>/dev/null; echo "*/5 * * * * /srv/mymusic/app/scripts/duckdns-update.sh >> /var/log/mymusic-duckdns.log 2>&1") | crontab -
   ```

---

## 2. HTTPS tự động & Gia hạn Chứng chỉ (Caddy + Let's Encrypt)
- Caddy (`deploy/Caddyfile`) tự động:
  - Chuyển hướng mọi request `http://<APP_DOMAIN>` → `https://<APP_DOMAIN>` (`308`).
  - Xin chứng chỉ TLS Let's Encrypt qua ACME HTTP-01 (port `80`) / TLS-ALPN-01 (port `443`).
  - Lưu chứng chỉ bền vững trong Docker volume `mymusic_caddy_data` và **tự động gia hạn trước khi hết hạn ~30 ngày**.
- Kiểm tra chứng chỉ thực tế từ máy ngoài sau khi deploy:
  ```bash
  curl -I http://<APP_DOMAIN>
  curl -I https://<APP_DOMAIN>/api/health
  echo | openssl s_client -servername <APP_DOMAIN> -connect <APP_DOMAIN>:443 2>/dev/null | openssl x509 -noout -dates -issuer
  ```

---

## 3. Firewall, Hardening & Giám sát (0 USD)
1. **Hardening UFW & SSH (trên Cloud VM):**
   ```bash
   sudo bash scripts/security-hardening-vm.sh
   ```
2. **Giám sát định kỳ (Health, Disk, TLS Expiry, Restarts, Failed Logins):**
   ```bash
   (crontab -l 2>/dev/null; echo "0 * * * * /srv/mymusic/app/scripts/monitor.sh >> /var/log/mymusic-monitor.log 2>&1") | crontab -
   ```

---

## 4. Backup & Khôi phục Thảm họa (Recovery)
- **Backup tự động hàng ngày lúc 03:00 sáng:**
  ```bash
  (crontab -l 2>/dev/null; echo "0 3 * * * /srv/mymusic/app/scripts/backup.sh >> /var/log/mymusic-backup.log 2>&1") | crontab -
  ```
- **Khôi phục PostgreSQL an toàn:**
  ```bash
  bash scripts/restore.sh /srv/mymusic/backups/mymusic_db_YYYYMMDD_HHMMSS.dump --confirm
  ```
- **Đổi mật khẩu Admin khẩn cấp:**
  ```bash
  docker exec -it mymusic-backend npx tsx scripts/change-password.ts admin
  ```
