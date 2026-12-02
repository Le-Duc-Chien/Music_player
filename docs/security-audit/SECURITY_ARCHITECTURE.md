# MY MUSIC — SECURITY ARCHITECTURE (CURRENT VS. RECOMMENDED)

**Ngày lập:** 2026-12-02 (Đã cập nhật sau Phase Security Remediation)  
**Mô hình triển khai:** Cloud-Only 0 USD/tháng (Oracle Cloud Always Free ARM64 + Docker Compose + Caddy 2 + PostgreSQL 17 + OCI Block Volume).  
**Trạng thái triển khai kiến trúc mục tiêu:** Toàn bộ thay đổi ứng dụng & IaC trong Section 2 (Admin MFA, idle timeout, session rotation, `mymusic_app` DML role, dedicated `migrate` container, pinned images, non-root Caddy, `read_only`/`cap_drop: [ALL]`, Caddy token redaction, AES-256-CBC encrypted backups) đã được triển khai vào source code và IaC; chờ xác minh 7 mục runtime trên OCI VM (`NV-01`–`NV-07`).

---

## 1. Kiến trúc bảo mật hiện tại (Current Security Architecture)

```mermaid
flowchart TD
    Internet["Internet Users (Admin / Member / Guest)"]
    Caddy["Caddy 2 Reverse Proxy (:80 / :443)<br/>- Auto HTTPS Let's Encrypt<br/>- Security Headers & CSP<br/>- Static React SPA (/srv/www)<br/>- Access Log (logs /api/shares/token!)<br/>- Runs as root"]
    Backend["Express 5 API (internal:3001)<br/>- Non-root uid 1001<br/>- Helmet + CORS Allowlist<br/>- Rate Limit (IP only, in-memory)<br/>- Argon2id + HttpOnly SHA-256 Session + CSRF<br/>- NO Admin MFA / NO Idle Timeout<br/>- Runtime npx prisma migrate deploy"]
    PG["PostgreSQL 17 (internal:5432)<br/>- No public port<br/>- App connects as SUPERUSER<br/>- Plaintext ShareLink.token"]
    Storage["OCI Block Volume (/srv/mymusic/storage)<br/>- music/ covers/ temp/ quarantine/ trash/<br/>- UUID filenames + resolveSafePath()<br/>- Outside webroot"]
    Backup["Local Backups (/srv/mymusic/backups)<br/>- chmod 700/600<br/>- Unencrypted pg_dump & tar.gz"]

    Internet -->|HTTPS 443 / HTTP 80| Caddy
    Caddy -->|HTTP internal| Backend
    Backend -->|TCP internal:5432| PG
    Backend -->|Bind mount rw| Storage
    PG -.->|cron backup.sh| Backup
```

### Tóm tắt vùng tin cậy (Trust Boundaries) hiện tại
1. **Internet → Caddy (Public Perimeter):** Chặn port `5432` và `3001` ở tầng mạng; Caddy cấp TLS tự động và phục vụ SPA tách biệt khỏi thư mục nhạc. *Điểm yếu:* Caddy chạy `root`, log token chia sẻ trong URL, áp dụng `max_size 512MB` chung cho mọi `/api/*`.
2. **Caddy → Backend (Application Tier):** Xác thực bằng Cookie `HttpOnly` + `X-CSRF-Token`, kiểm tra RBAC/ownership và magic bytes. *Điểm yếu:* Thiếu MFA cho `ADMIN`, thiếu per-account lockout, `zod` có CVE High, thiếu validate UUID trên Phase 5, `avatar`/`coverPath` cho phép `data:image/svg+xml`, thiếu cap kết nối streaming đồng thời.
3. **Backend → PostgreSQL & Storage (Data Tier):** Không public port `5432`, file tách khỏi public webroot. *Điểm yếu:* Backend dùng PostgreSQL superuser, `ShareLink.token` lưu plaintext, backup chưa mã hóa at-rest.

---

## 2. Kiến trúc bảo mật đề xuất (Target Hardened Security Architecture)

```mermaid
flowchart TD
    Internet["Internet Users (Admin / Member / Guest)"]
    FW["OCI Security List + VM UFW<br/>- TCP 22 (Admin CIDR + Key-only)<br/>- TCP 80 / 443 + UDP 443 ONLY"]
    Caddy["Caddy 2 (Non-root, Pinned Digest, Read-only FS)<br/>- Auto HTTPS + Conditional HSTS<br/>- Redact /shares/* tokens in access.log<br/>- Route-scoped body limits (512MB upload / 4MB API)"]
    Backend["Express 5 API (uid 1001, Pinned Digest, Read-only FS, cap_drop ALL)<br/>- Admin TOTP MFA + Recovery Codes<br/>- Argon2id + Idle Timeout + Session Rotation<br/>- IP + Per-Account Rate Limit & Stream Concurrency Cap<br/>- Strict UUID/URI/Magic-Byte Validation + Audit Logger<br/>- Upgraded Zod & Zero Runtime npx"]
    PG["PostgreSQL 17 (internal:5432, Pinned Digest)<br/>- Least-Privilege Role: mymusic_app (DML only)<br/>- Separate Migrator Role (DDL only)<br/>- Hashed ShareLink.tokenHash (SHA-256)"]
    Storage["OCI Block Volume (/srv/mymusic/storage)<br/>- Disk Quota + Hourly temp/ Orphan Sweeper<br/>- Validated Image/Audio Buckets"]
    Backup["Encrypted Backups (age/gpg)<br/>- Local chmod 600 + Off-site OCI Object Storage (20GB Free)"]

    Internet --> FW
    FW --> Caddy
    Caddy -->|HTTP internal| Backend
    Backend -->|mymusic_app role| PG
    Backend -->|Bind mount| Storage
    PG -.->|Encrypted backup.sh| Backup
```

### Các nguyên tắc cải tiến trọng tâm (vẫn giữ chi phí 0 USD/tháng)
1. **Identity & Access Hardening:** Bắt buộc TOTP MFA cho `ADMIN`, tách quyền chia sẻ công khai của `MEMBER` có quota & thời hạn, bổ sung idle timeout + session rotation + audit log.
2. **Least Privilege từ Container tới Database:** Tách role PostgreSQL `mymusic_app` (chỉ DML) khỏi superuser; chạy migration bằng image/job có lock dependency (không dùng `npx` tải động); áp dụng `read_only`, `cap_drop: [ALL]`, non-root cho cả Caddy, pin SHA256 digest và giới hạn tài nguyên (`mem_limit`/`pids_limit`).
3. **Zero Plaintext Sensitive Data in Logs & Backups:** Redact token trong Caddy logs, băm `ShareLink.token` trong DB, và mã hóa bản sao lưu bằng `age`/`gpg` trước khi đồng bộ lên OCI Object Storage (20GB Always Free).
4. **Resilience Against Abuse:** Giới hạn số kết nối streaming đồng thời, kiểm tra ownership trước khi buffer upload vào RAM, dọn rác `storage/temp/` tự động và chống account enumeration + timing side-channel.
