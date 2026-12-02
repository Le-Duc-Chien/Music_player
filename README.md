# My Music — Personal Cloud Music Player

Website nghe nhạc cá nhân & nhóm nhỏ vận hành **100% online trên Cloud** (mục tiêu chi phí **0 USD/tháng**, Strict Free-Tier), giao diện Dark Mode lấy cảm hứng từ Spotify, hoàn thiện qua Phases 1–8 + **Comprehensive Security Audit (OWASP ASVS 5.0.0)** + **Phase Security Remediation**.

> **Trạng thái hiện tại:** **`COMPLETED WITH LIMITATIONS`**
> - **Hoàn thành & Đã xác minh trên Source Code / Local PostgreSQL 17:** Toàn bộ chức năng Phase 1–8, **19/19 security findings (`FIND-001`–`FIND-019`)** đã khắc phục, **`39/39` Vitest/Supertest tests PASS** (6 suites), production build xanh cả `server/` (`tsc`) và `client/` (`tsc && vite build`), 4 migrations kiểm chứng từ đầu trên DB cô lập.
> - **Đang chờ triển khai hạ tầng thật:** 7 hạng mục OCI VM live (`NV-01`–`NV-07`), Docker local runtime build (Docker chưa cài trên máy Windows này), và `pg_dump`/`pg_restore` drill trên container PostgreSQL thật.

---

## 1. Công nghệ & Kiến trúc

- **Frontend (`client/`):** React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Lucide Icons (Spotify-inspired Dark Mode, Desktop/Tablet/Mobile responsive, HTML5 Audio Engine hỗ trợ Background Playback, Queue, Shuffle, Repeat, Speed `0.5x–1.5x`, Shared View `/share/:token`, Admin MFA OTP screen).
- **Backend (`server/`):** Node.js 22 + Express 5 + TypeScript + Zod v4 (`4.6.7`) + Multer + `file-type` + `music-metadata`.
- **Database:** PostgreSQL 17 + Prisma ORM (`6.19.3`) — chỉ lưu metadata, người dùng, phiên, playlist, lịch sử, share token hash (tuyệt đối không lưu binary nhạc trong DB).
- **Storage:** Filesystem Abstraction (`IStorageProvider`) lưu trên Cloud Block Volume (`/srv/mymusic/storage`) tách khỏi public webroot (`music/`, `covers/embedded/`, `covers/manual/`, `temp/`, `quarantine/`, `trash/`), đặt tên UUID, kiểm tra magic bytes + SHA-256 + pixel decompression bomb guard.
- **Security Controls:** Argon2id, RFC 6238 TOTP MFA cho `ADMIN` (AES-256-GCM secret + 8 recovery codes một lần), HttpOnly + Secure + SameSite Cookie Session (`SHA-256` tokenHash, idle timeout, rotation, `logout-all`), CSRF (`X-CSRF-Token` constant-time), RBAC + IDOR protection, IP + per-account lockout, concurrent stream cap, encrypted backups (`AES-256-CBC` PBKDF2 600k), hardened Docker Compose + Caddy 2 Automatic HTTPS.

---

## 2. Chạy phát triển cục bộ (Local Development)

Yêu cầu: Node.js `>= 22` (đã xác minh trên `Node v24.14.1`).

```bash
# Terminal 1: Khởi chạy PostgreSQL 17 cục bộ (embedded-postgres, UTF-8, port 5433)
cd server
npm install
npm run db:local

# Terminal 2: Áp dụng 4 migrations, seed tài khoản dev (bị chặn ở NODE_ENV=production) & chạy API (port 3001)
cd server
npx prisma migrate deploy
npm run db:seed
npm run dev

# Terminal 3: Khởi chạy Frontend (port 5173, tự động proxy /api -> 3001)
cd client
npm install
npm run dev
```

---

## 3. Build & Automated Tests

```bash
# Backend: TypeScript build + 39/39 Vitest/Supertest tests (6 suites) + dependency audit
cd server
npm run build
npm test
npm audit

# Frontend: TypeScript + Vite production build + dependency audit
cd client
npm run build
npm audit
```

---

## 4. Bộ tài liệu bàn giao (Project Handover Docs)

- **Báo cáo bàn giao tổng kết:** [docs/FINAL_PROJECT_COMPLETION_REPORT.md](docs/FINAL_PROJECT_COMPLETION_REPORT.md)
- **Kiến trúc hệ thống:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Hướng dẫn triển khai Production (OCI 0 USD):** [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) & [DEPLOYMENT.md](DEPLOYMENT.md)
- **Vận hành bảo mật (MFA, Logs, Incident, Secret Rotation):** [docs/SECURITY_OPERATIONS.md](docs/SECURITY_OPERATIONS.md) & [SECURITY.md](SECURITY.md)
- **Quy trình Backup & Restore mã hóa:** [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md)
- **Production Go-Live Checklist (`NV-01`–`NV-07`):** [docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md)
- **Phân tích chi phí 0 USD & Free Tier:** [docs/COST_AND_FREE_TIER.md](docs/COST_AND_FREE_TIER.md)
- **Release Notes:** [docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md)
- **Hồ sơ kiểm toán & khắc phục bảo mật:** `docs/security-audit/`
- **Đặc tả API & DB:** [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md), [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md), [docs/postman_collection.json](docs/postman_collection.json)
