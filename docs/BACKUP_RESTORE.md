# MY MUSIC — ENCRYPTED BACKUP & RESTORE GUIDE

**Phiên bản:** v1.0.0  
**Cập nhật:** 2026-12-02

---

## 1. Kiến trúc Backup mã hóa At-Rest (0 USD)

- **Database Backup:** `pg_dump --format=custom --no-owner --no-privileges` pipe trực tiếp vào `openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt` (không ghi file `.dump` plaintext xuống đĩa).
- **Storage Backup (tùy chọn `--with-storage`):** `tar -czf -` (loại trừ `temp/*`) pipe qua `openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt`.
- **Quản lý Key:** Khóa mã hóa lưu tại `/etc/mymusic/backup.key` (`chmod 600`, sở hữu bởi user vận hành/root), **nằm ngoài** thư mục backup `/srv/mymusic/backups` và **tuyệt đối không** commit lên Git hay lưu trong `.env`.
- **Quyền thư mục:** `/srv/mymusic/backups` (`chmod 700`), mọi file `.dump.enc` / `.tar.gz.enc` (`chmod 600`).

---

## 2. Thiết lập lần đầu trên Cloud VM

```bash
# 1. Tạo key mã hóa backup 256-bit (lưu bản sao offline vào Password Manager!)
sudo mkdir -p /etc/mymusic
openssl rand -hex 32 | sudo tee /etc/mymusic/backup.key >/dev/null
sudo chmod 600 /etc/mymusic/backup.key

# 2. Chạy thử backup thủ công
bash /srv/mymusic/app/scripts/backup.sh
# Hoặc kèm storage:
bash /srv/mymusic/app/scripts/backup.sh --with-storage

# 3. Cài cron tự động 03:00 mỗi ngày
(crontab -l 2>/dev/null; echo "0 3 * * * /srv/mymusic/app/scripts/backup.sh >> /var/log/mymusic-backup.log 2>&1") | crontab -
```

---

## 3. Quy trình Restore & Xác minh

```bash
# 1. Chụp backup hiện tại trước khi restore
bash /srv/mymusic/app/scripts/backup.sh

# 2. Khôi phục từ bản mã hóa (yêu cầu cờ --confirm)
bash /srv/mymusic/app/scripts/restore.sh /srv/mymusic/backups/mymusic_db_YYYYMMDD_HHMMSS.dump.enc --confirm
```

Script `scripts/restore.sh` tự động:
1. Giải mã stream và kiểm tra tính hợp lệ bằng `pg_restore --list`.
2. Dừng container `backend` để tránh ghi đồng thời.
3. Thực hiện `pg_restore --clean --if-exists --no-owner --no-privileges`.
4. Khởi động lại `backend` và kiểm tra `/api/health`.

---

## 4. Kết quả Backup / Restore & Migration Drill (`2026-12-02`)

| Hạng mục Drill | Môi trường | Kết quả | Ghi chú |
|---|---|---|---|
| **Prisma 4-Migration From-Scratch Drill** (`init` → `phase3` → `phase5` → `security_remediation`) | Local PostgreSQL 17 (`127.0.0.1:5433`, DB cô lập `mymusic_migration_drill`) | **PASS** | Áp dụng đủ 4 migrations, xác minh đủ 11 bảng (`_prisma_migrations`, `albums`, `favorites`, `listening_history`, `mfa_recovery_codes`, `playlist_songs`, `playlists`, `sessions`, `share_links`, `songs`, `users`), dọn sạch DB tạm không ảnh hưởng DB chính. |
| **Encrypted `pg_dump` + `openssl` + `pg_restore` Container Drill (`scripts/backup.sh` & `restore.sh`)** | Windows host (không có `docker`, `pg_dump.exe`, `openssl.exe`) | **NOT VERIFIED** | Bắt buộc chạy xác minh ngay sau khi cấp phát OCI Ubuntu VM & Docker (xem `docs/PRODUCTION_CHECKLIST.md`). |
