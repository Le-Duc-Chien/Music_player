# MY MUSIC — PRODUCTION GO-LIVE & OCI VERIFICATION CHECKLIST

**Phiên bản:** v1.0.0  
**Cập nhật:** 2026-12-02

> **Phân biệt rõ 3 mức độ xác minh:**
> 1. **Source / IaC Verified:** Đã kiểm tra trên source code, Dockerfile, `docker-compose.yml`, `Caddyfile`, `scripts/*.sh` và 39/39 automated tests trên Local PostgreSQL 17.
> 2. **Docker Local Verified:** `NOT VERIFIED` (Docker chưa cài trên máy Windows cục bộ).
> 3. **OCI VM Live Verified:** `NOT VERIFIED` (chủ dự án chưa cấp phát Oracle Cloud VM).

---

## 1. Pre-Production Checklist (Thực hiện trước khi mở Public Internet)

- [ ] Xác nhận OCI Console hiển thị nhãn **Always Free-eligible** cho VM (`VM.Standard.A1.Flex` hoặc `E2.1.Micro`) & tổng Boot + Block Volume `<= 200 GB` (10 VPUs Balanced, KHÔNG bật Paid Backup Policy).
- [ ] Mount OCI Block Volume bền vững vào `/srv/mymusic/storage` bằng `sudo bash scripts/setup-block-volume.sh /dev/<device>`.
- [ ] Tạo `.env.production` từ `.env.production.example` (`chmod 600 .env.production`) với giá trị ngẫu nhiên `openssl rand -hex 32` cho `POSTGRES_PASSWORD`, `POSTGRES_APP_PASSWORD`, `MFA_ENCRYPTION_KEY`; đặt `ADMIN_REQUIRE_MFA=true`, `COOKIE_SECURE=true`, `CORS_ORIGINS=https://<subdomain>.duckdns.org`.
- [ ] Tạo key mã hóa backup `/etc/mymusic/backup.key` (`chmod 600`) và lưu bản sao offline vào Password Manager.
- [ ] Chạy `sudo bash scripts/security-hardening-vm.sh <admin-ip>/32`.
- [ ] Khởi chạy migration job & stack:
  ```bash
  docker compose --env-file .env.production build
  docker compose --env-file .env.production up -d postgres
  docker compose --env-file .env.production run --rm migrate
  docker compose --env-file .env.production up -d backend caddy
  ```

---

## 2. Bảng xác minh bắt buộc 7 hạng mục OCI Live (`NV-01` → `NV-07`)

| ID | Hạng mục | Trạng thái hiện tại | Lệnh xác minh trên OCI VM | Tiêu chí PASS |
|---|---|---|---|---|
| **NV-01** | UFW & OCI Security Lists | `NOT VERIFIED` | `sudo ufw status verbose` & quét port từ ngoài (`nc -zv <IP> 5432 3001`) | Chỉ mở TCP `22`, `80`, `443` & UDP `443`; port `5432`, `3001` bị chặn hoàn toàn. |
| **NV-02** | SSH Live Config | `NOT VERIFIED` | `sudo sshd -T \| grep -E 'permitrootlogin\|passwordauthentication\|pubkeyauthentication'` | `permitrootlogin no`, `passwordauthentication no`, `pubkeyauthentication yes`. |
| **NV-03** | OS Patches & Permissions | `NOT VERIFIED` | `stat -c '%a %U:%G %n' .env.production /etc/mymusic/backup.key /srv/mymusic/backups /srv/mymusic/storage` | `.env.production` & `backup.key` là `600`, `backups/` là `700`, `unattended-upgrades` active. |
| **NV-04** | Let's Encrypt TLS Live | `NOT VERIFIED` | `curl -sI https://<domain>/api/health` & `openssl s_client -connect <domain>:443 -servername <domain>` | Chứng chỉ Let's Encrypt hợp lệ, TLS 1.2/1.3, có header `Strict-Transport-Security`. |
| **NV-05** | Docker Daemon & Trivy | `NOT VERIFIED` | `docker inspect mymusic-backend mymusic-caddy` & `trivy image` | Non-root (`1001`/`1000`), `ReadonlyRootfs: true`, `CapDrop: ["ALL"]`, không lộ `/var/run/docker.sock`. |
| **NV-06** | PostgreSQL Runtime | `NOT VERIFIED` | `docker exec mymusic-postgres psql -U mymusic -d mymusic -c "\du"` & `SHOW max_connections;` | Role `mymusic_app` KHÔNG có `Superuser`/`Create role`/`Create DB`; `listen_addresses` chỉ internal. |
| **NV-07** | `.env.production` Live | `NOT VERIFIED` | `ls -la .env.production` & `docker logs mymusic-backend --tail 20` | Quyền `600`, backend khởi động sạch qua production validation, không in secret ra log. |

---

## 3. Post-Production & Monitoring Checklist

- [ ] Tạo tài khoản `ADMIN` đầu tiên hoặc đổi mật khẩu ngay (`docker exec -it mymusic-backend node dist/scripts/change-password.js admin`), sau đó **bật TOTP MFA** và lưu 8 recovery codes offline.
- [ ] Thực hiện 1 lần **Encrypted Backup & Restore Drill** trên database test trong `mymusic-postgres` để xác minh `scripts/backup.sh` + `scripts/restore.sh`.
- [ ] Cài cron `scripts/duckdns-update.sh` (5 phút/lần), `scripts/backup.sh` (03:00 mỗi ngày), `scripts/monitor.sh` (mỗi giờ).
- [ ] Kiểm tra rollback plan: luôn giữ bản dump mã hóa trước mỗi lần nâng cấp image hoặc migration.
