# MY MUSIC — COST PROTECTION & 0 USD FREE-TIER ANALYSIS

**Cập nhật:** 2026-12-02  
**Mục tiêu:** Vận hành My Music hoàn toàn online với chi phí định kỳ **0 USD/tháng**, không phụ thuộc thiết bị cá nhân của chủ dự án, không tự nâng cấp dịch vụ trả phí.

> [!WARNING]
> Chính sách Always Free, hạn mức tài nguyên và khả dụng capacity (đặc biệt ARM64 `VM.Standard.A1.Flex`) phụ thuộc vào điều khoản hiện hành của nhà cung cấp Cloud tại thời điểm cấp phát. Chủ dự án **bắt buộc xác minh nhãn `Always Free-eligible`** trực tiếp trên Console trước khi tạo bất kỳ tài nguyên nào.

---

## 1. Bảng kiểm tra chi phí từng thành phần

| Thành phần | Phương án đề xuất | Hạn mức Free Tier tham khảo | Chi phí mục tiêu | Rủi ro phát sinh phí |
|---|---|---|---|---|
| **Frontend** | Self-host static React SPA trên Caddy container trong cùng VM | Bao gồm trong VM | **0 USD** | Không (nếu không dùng paid CDN) |
| **Backend** | Node.js Express container trên OCI Always Free (`VM.Standard.A1.Flex` 1–2 OCPU, 6–12 GB RAM hoặc `E2.1.Micro`) | Tối đa 4 OCPU + 24 GB RAM A1.Flex (hoặc 2 Micro) | **0 USD** *(cần xác minh Console)* | Chọn shape ngoài Always Free; tự nâng cấp sang Pay-As-You-Go (PAYG) |
| **PostgreSQL** | Self-host PostgreSQL 17 container trên cùng VM | Bao gồm trong Boot/Block Volume | **0 USD** | Không (tránh dùng OCI Autonomous DB vượt hạn mức hoặc RDS trả phí) |
| **Music Storage** | OCI Block Volume 100 GB gắn `/srv/mymusic/storage` (+ Boot Volume 50 GB) | Tổng Boot + Block Volume tối đa **200 GB** (10 VPUs Balanced) | **0 USD** *(cần xác minh Console)* | Vượt 200 GB tổng; chọn >10 VPUs (Higher Performance); bật Auto-Tune |
| **Domain** | DuckDNS (`*.duckdns.org`) + `scripts/duckdns-update.sh` | Miễn phí tối đa 5 subdomain | **0 USD** | Mua tên miền thương mại (`.com`/`.vn`) |
| **HTTPS / TLS** | Let's Encrypt Automatic HTTPS tích hợp trong Caddy 2 | Miễn phí, tự gia hạn 90 ngày | **0 USD** | Không |
| **Backup** | Local encrypted backup (`scripts/backup.sh` AES-256-CBC) trên Block Volume | Nằm trong hạn mức 200 GB | **0 USD** | Bật OCI Scheduled Volume Backup Policy trả phí; vượt 20 GB nếu dùng OCI Object Storage |
| **Monitoring** | Self-host `scripts/monitor.sh` + Docker log rotation | Chạy cron cục bộ trên VM | **0 USD** | Dùng SaaS APM/Logging trả phí (Datadog, Sentry Paid) |

---

## 2. Phương án thay thế miễn phí nếu OCI A1.Flex hết Capacity

1. **OCI `VM.Standard.E2.1.Micro` (AMD64, 1 GB RAM + 2 GB swap):** Vẫn nằm trong Always Free, đủ chạy Caddy + Express + PostgreSQL cho 1–5 người dùng gia đình (giảm `mem_limit` trong `docker-compose.yml` tương ứng).
2. **Tách tầng Free-Tier khác (chỉ khi chủ dự án chấp nhận thay đổi kiến trúc):**
   - Frontend: Cloudflare Pages / GitHub Pages (miễn phí).
   - Backend + DB + Storage: Cần lưu ý các PaaS free-tier (Render, Fly.io, Supabase) thường sleep khi idle hoặc giới hạn storage 500 MB–1 GB, **không** phù hợp lưu nhiều file FLAC như OCI Block Volume 100 GB.
