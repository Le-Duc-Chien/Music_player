# Learning Progress — My Music

## Giai đoạn hiện tại
- **Phase:** Phase 4 — Real Audio Streaming + Spotify-Style Music Player
- **Trạng thái:** Hoàn thành Phase 1, Phase 2, Phase 3 & Phase 4 (`20/20` Vitest/Supertest tests PASS, Browser E2E FLAC `206 Partial Content` PASS trên Desktop & Mobile `390px`, build xanh cả `client/` và `server/`). **Phase 5 chưa bắt đầu (đang chờ phê duyệt).**
- **Cập nhật lần cuối:** 2026-12-02

---

## 1. Công việc đã hoàn thành
- Kiểm tra môi trường Sandbox (`Node v24.14.1`, `npm 10.9.0`) và thư mục `D:\Music_player`.
- Khởi tạo Frontend React + Vite + TypeScript + Tailwind CSS v4 + Lucide Icons trong `client/`.
- Xây dựng Design System Spotify-inspired Dark Mode (`#121212`, `#000000`, `#181818`, `#242424`, `#1DB954`).
- Tạo bộ Mock Data tách riêng (`services/mockData.ts`) gồm 6 album, 22 bài hát (nhiều nghệ sĩ, định dạng MP3/WAV/FLAC/M4A, 2 bài chưa có album, có dữ liệu Recently Played & Recently Added) cùng trình tạo SVG Artwork nội bộ không lỗi ảnh.
- Xây dựng state quản lý tập trung (`MusicContext`, `ToastContext`) tuân thủ Business Rules (xóa album giữ nguyên bài hát, xác nhận khi xóa, cảnh báo file trùng, ảnh bìa thủ công ưu tiên hơn ảnh nhúng).
- Xây dựng đầy đủ các component layout, modals, queue drawer, toast notifications, Desktop Bottom Player, Mobile Mini Player và Full-screen Mobile Player.
- Xây dựng đầy đủ 7 trang: Home, Search, Songs, Albums, Album Detail, Upload UI và Settings.
- Kiểm thử trực tiếp bằng trình duyệt trên `1440px`, `1024px`, `768px`, `390px`, `360px` và xác minh production build.
- Hoàn thiện bộ tài liệu bắt buộc trong `docs/` và `README.md`.
- **Cập nhật thêm (Cấp tài khoản độc quyền cho Admin):** Bỏ hoàn toàn chức năng tự tạo tài khoản trên `LoginPage.tsx` (chỉ còn màn hình đăng nhập). Chuyển toàn bộ quyền cấp/thu hồi tài khoản vào tab **Quản lý Tài khoản** trong `AdminPage.tsx` (`adminCreateUser`, `adminDeleteUser`). Đã kiểm thử end-to-end: Admin cấp tài khoản `khanhlinh / 1234` → đăng xuất → đăng nhập thành công bằng `khanhlinh` với không gian độc lập và không thấy trang Admin (0 lỗi console).
- **Cập nhật thêm (Trang Hồ sơ Account chuẩn Spotify):** Tham khảo trực tiếp trang Profile của Spotify (`open.spotify.com/user/...`), xây dựng `ProfilePage.tsx` với Hero gradient chuyển màu liền mạch xuống `#121212`, Avatar tròn lớn có bóng đổ và hỗ trợ tải ảnh đại diện tùy chỉnh, tên hiển thị đậm cỡ lớn, dòng thống kê gọn (`Album cá nhân • Bài hát • Yêu thích • @username`), Action Bar (`Chỉnh sửa hồ sơ` + menu `...`), **Nghệ sĩ nghe nhiều nhất** (card tròn), **Bài hát nghe nhiều nhất** (danh sách đánh số) và **Album cá nhân** (card vuông bo góc + nút Play khi hover). Đồng thời nâng cấp `Header.tsx` với nút **Avatar tròn mở Menu tài khoản** chuẩn Spotify. Đã kiểm thử Desktop (`1440px`) & Mobile (`390px`) — 0 lỗi console, 0 tràn ngang.
- **Cập nhật kiến trúc Cloud-Only 0 USD (Tài liệu — chưa đổi code):** Kiểm tra hiện trạng dự án (`D:\Music_player`, chưa có `.git`, Phase 1 Frontend hoàn chỉnh), xác minh chính sách chính thức của Oracle Cloud Always Free, DuckDNS và Let's Encrypt; cập nhật đồng bộ toàn bộ tài liệu sang kiến trúc **Cloud-Only Runtime (0 USD/tháng)**: Oracle Cloud Always Free Ampere A1 ARM64 + PostgreSQL + Prisma ORM + Block Volume Storage + Docker Compose + Caddy + DuckDNS + Let's Encrypt + cơ chế Backup 0 USD. Đang chờ phê duyệt trước khi triển khai Phase 2.
- **Hoàn tất Phase 1 & An toàn Git (Phase 1 Finalization):**
  - **Git Repository:** Đã khởi tạo Git trên nhánh `main`, kết nối remote `origin` (`https://github.com/Le-Duc-Chien/Music_player.git`), tạo baseline commit `db67646` (51 file sạch, loại trừ hoàn toàn `node_modules/`, `dist/`, `.env`, dữ liệu cá nhân bằng `.gitignore`) và push lên `origin/main`.
  - **Sửa văn bản UI Phase 1:** Cập nhật các mô tả cũ (`PC cá nhân`, `mạng Wi-Fi`, `SQLite`, `Local PC Only`) trong `SettingsPage.tsx` và `UploadPage.tsx` sang mô tả chính xác của kiến trúc Cloud mục tiêu (`Cloud Server`, `PostgreSQL`, `Cloud Storage`, `truy cập qua Internet`). Không thay đổi logic hay triển khai Backend.
  - **Kiểm chứng:** `npm run build` (`tsc && vite build`) thành công trong `390ms` (0 lỗi TypeScript); kiểm thử trực tiếp trên trình duyệt Desktop (`1440px`) & Mobile (`390px`) xác nhận điều hướng, Settings, Upload mẫu, Album và Music Player mô phỏng hoạt động bình thường, 0 lỗi console, 0 tràn ngang.
  - **Trạng thái:** Phase 1 đã hoàn tất & đóng gói an toàn. Phase 2 chưa bắt đầu (đang chờ phê duyệt).
- **Hoàn thành Phase 2 (Backend + PostgreSQL + Prisma + Auth + Frontend Integration):**
  - **Backend Architecture (`server/`):** Khởi tạo Express 5 + TypeScript theo kiến trúc phân lớp (`config/`, `controllers/`, `services/`, `routes/`, `middleware/`, `validators/`, `utils/`, `types/`).
  - **PostgreSQL + Prisma ORM:** Triển khai 4 model cốt lõi (`User`, `Album`, `Song`, `Session`) với UUID PK, FK constraints (`Album -> Song` dùng `ON DELETE SET NULL`), unique `username`/`email`, indexes, migration `20261201141717_init` và seed `prisma/seed.ts` (3 tài khoản Argon2id, 6 album, 23 bài hát metadata). Bổ sung script `scripts/local-postgres.ts` dùng `embedded-postgres` (UTF-8) phục vụ dev/test cục bộ không cần Docker.
  - **Auth & Security:** Argon2id, HttpOnly Cookie (`mymusic_session`), SHA-256 session `tokenHash`, CSRF protection (`X-CSRF-Token`), Rate Limiting (`express-rate-limit`), Helmet, CORS allowlist, Zod validation, centralized error handler. Không lưu auth token trong `localStorage`.
  - **REST APIs & RBAC:** `/api/auth/*`, `/api/users/*` (me + Admin list/create/role/status/delete), `/api/albums/*`, `/api/songs/*` (metadata only, ownership check, soft delete cho Member, restore & permanent delete cho Admin). Kèm Postman collection (`docs/postman_collection.json`).
  - **Frontend Integration:** Kết nối `AuthContext` & `MusicContext` với Backend qua `services/api.ts` và Vite proxy (`/api`), hỗ trợ loading state, xử lý session hết hạn (`401`), giữ nguyên 100% giao diện Phase 1.
  - **Kiểm chứng:** `npm test` (Vitest + Supertest trên PostgreSQL thật): **10/10 PASS**; `npm run build` (`client` + `server`): **0 lỗi TypeScript**; E2E browser check: **6/6 PASS**, 0 lỗi console.
- **Hoàn thành Phase 3 (Real Upload + Metadata Extraction + Cloud-Ready Storage):**
  - **Storage Abstraction (`server/src/storage/`):** Triển khai `IStorageProvider`, `FilesystemStorage` (cấu hình qua `STORAGE_ROOT`, sẵn sàng mount Cloud Block Volume `/srv/mymusic/storage`, gồm `music/`, `covers/embedded/`, `covers/manual/`, `temp/`, `quarantine/`, `trash/`), đặt tên UUID, chống path traversal, chống ghi đè, dọn `temp/` tự động và cơ chế bù trừ (compensation cleanup) nếu ghi DB thất bại.
  - **Validation & Metadata (`fileValidation.ts`):** Stream upload ra đĩa qua `multer.diskStorage` (không buffer file lớn vào RAM), kiểm tra chữ ký định dạng thực (magic bytes bằng `file-type` + fallback header) cho `MP3`, `WAV`, `FLAC`, `M4A`, trích xuất metadata & ảnh bìa nhúng bằng `music-metadata`, tính **SHA-256** phát hiện file trùng lặp (kể cả khi đổi tên file hoặc khác user, không lộ thông tin riêng tư).
  - **Artwork & Safe Deletion:** Ưu tiên hiển thị `Manual > Embedded > Default` qua endpoint xác thực `GET/POST/DELETE /api/songs/:id/cover` (tuyệt đối không lộ `storagePath` vật lý). Xóa mềm di chuyển file `music/ -> trash/`; Admin khôi phục `trash/ -> music/`; Admin xóa vĩnh viễn kiểm tra không còn bản ghi tham chiếu trước khi xóa file vật lý.
  - **Database Migration:** `20261201143535_phase3_upload_metadata_artwork` (bổ sung `bitrate`, `sample_rate`, `original_album_title`, `album_artist`, `embedded_cover_path`, `manual_cover_path` — bảo toàn 100% dữ liệu Phase 2).
  - **Frontend Integration:** Kết nối `UploadPage.tsx` với `POST /api/songs/upload` qua `XMLHttpRequest` có thanh tiến trình thực cho từng file, cảnh báo trùng SHA-256 (`409`), nút thử lại khi lỗi, chặn gửi trùng, và hiển thị cover qua `/api/songs/:id/cover`.
  - **Kiểm chứng:** `16/16` Vitest/Supertest tests PASS (`api.test.ts` + `phase3.upload.test.ts`), `5/5` E2E browser upload tests PASS (`0` lỗi console), build xanh cả `client/` & `server/`.
- **Hoàn thành Phase 4 (Real Audio Streaming + Spotify-Style Music Player):**
  - **Backend Streaming (`GET /api/songs/:id/stream` + `httpRange.ts`):** Stream trực tiếp từ `IStorageProvider.createReadStream` (64KB chunk, không buffer RAM), hỗ trợ đầy đủ HTTP Range đơn (`bytes=0-1023`, `bytes=1024-`, `bytes=-512`), trả `206 Partial Content` / `200 OK` / `416 Range Not Satisfiable`, xác thực Auth + Ownership + `!isDeleted`, tự động `stream.destroy()` khi client ngắt kết nối.
  - **Playback Metrics (`POST /api/songs/:id/play`):** Cập nhật `playCount` & `lastPlayedAt` chỉ 1 lần sau khi nghe vượt ngưỡng (`min(30s, 50% duration)`).
  - **Frontend Audio Engine (`audioEngine.ts` + `queueUtils.ts` + `MusicContext.tsx`):** Dùng 1 instance `HTMLAudioElement` duy nhất tồn tại xuyên suốt điều hướng trang (Background Playback), bỏ hoàn toàn timer mô phỏng, kiểm tra tương thích định dạng bằng `canPlayType()`, xử lý lỗi autoplay/mạng có nút Thử lại & Bài tiếp.
  - **Player & Queue Controls:** Play/Pause (`Space` shortcut), Next/Previous (`>3s` tua về đầu bài), Seek mượt theo `currentTime` thật, Volume/Mute, Playback Speed (`0.5x–1.5x`), Queue Drawer hỗ trợ Play Next, Reorder (lên/xuống), Remove, Clear Queue, Shuffle (bảo toàn bài đang phát & khôi phục thứ tự gốc khi tắt) và Repeat (`OFF`/`ONE`/`ALL`).
  - **Kiểm chứng:** `20/20` Vitest/Supertest tests PASS (`api.test.ts` + `phase3.upload.test.ts` + `phase4.streaming.test.ts`), Browser E2E phát trực tiếp album FLAC **TIX3 (Bức Tường)** nhận HTTP `206 Partial Content` (`audio/flac`), Seek, đổi tốc độ `1.25x`, Reorder Queue, chuyển trang Settings/Admin không gián đoạn nhạc, Mobile `390x844` `0` tràn ngang, `0` lỗi console.

## 2. File đã tạo và chỉnh sửa
- Root: `.gitignore`, `.env.example`, `README.md`
- Client config: `client/vite.config.ts`, `client/tsconfig.json`, `client/index.html`, `client/src/index.css`, `client/src/main.tsx`, `client/src/App.tsx`
- Types & Utils & Data: `client/src/types/music.ts`, `client/src/utils/format.ts`, `client/src/utils/artwork.ts`, `client/src/services/mockData.ts`
- Contexts & Hooks: `client/src/contexts/ToastContext.tsx`, `client/src/contexts/MusicContext.tsx`, `client/src/hooks/useMusic.ts`
- Components: `Sidebar.tsx`, `MobileNav.tsx`, `Header.tsx`, `MusicPlayer.tsx`, `MobilePlayerScreen.tsx`, `QueueDrawer.tsx`, `ToastContainer.tsx`, `Modal.tsx`, `AlbumModal.tsx`, `EditSongModal.tsx`, `ConfirmModal.tsx`
- Pages: `HomePage.tsx`, `SearchPage.tsx`, `SongsPage.tsx`, `AlbumsPage.tsx`, `AlbumDetailPage.tsx`, `UploadPage.tsx`, `SettingsPage.tsx`
- Docs: `docs/SRS.md`, `docs/DATABASE_DESIGN.md`, `docs/API_SPECIFICATION.md`, `docs/UI_DESIGN.md`, `docs/TEST_PLAN.md`, `docs/TEST_CASES.md`, `docs/learning_progress.md`

## 3. Kiến thức đã áp dụng
- Kiến trúc React + TypeScript strict mode (`verbatimModuleSyntax`, `noUnusedLocals`, `erasableSyntaxOnly`).
- Tailwind CSS v4 với `@tailwindcss/vite` và `@theme` tokens.
- Responsive layout 3 tầng (Desktop full sidebar, Tablet icon rail, Mobile bottom nav + floating mini player + full-screen player) không tràn ngang.
- Tạo SVG Data-URI artwork để đảm bảo 0 broken images và tải tức thì.

## 4. Lỗi phát hiện & Lỗi đã xử lý
1. **Lỗi PowerShell nuốt dấu `--` khi chạy `npm create vite` và `npm run dev`:**
   - *Phát hiện:* `npm create vite` ban đầu tạo template vanilla-ts; và `npm run dev -- --port 5173` truyền `5173` thành thư mục root cho Vite khiến `GET /` trả về `404`.
   - *Đã xử lý:* Cài đặt React + `@vitejs/plugin-react`, cấu hình `vite.config.ts`/`tsconfig.json` chuẩn React TS, và khởi chạy dev server bằng `npx vite --port 5173 --strictPort`.
2. **Toast Notification ở góc dưới bên phải có thể che tạm nút "Tải lên" trên trang Upload:**
   - *Phát hiện:* Trong quá trình kiểm thử QA trên trình duyệt.
   - *Đã xử lý:* Chuyển vị trí `ToastContainer` lên góc trên bên phải (`top-20 right-4`) ngay dưới Header với `pointer-events-none` cho container.

## 5. Công việc còn lại (Các Phase sau — Kiến trúc Cloud-Only 0 USD)
- **Phase 2 (Chờ phê duyệt):** Khởi tạo Backend `server/` (Node.js + Express + TypeScript + PostgreSQL + Prisma ORM), Auth bảo mật (Argon2id, HttpOnly Cookie Session, CSRF, Rate Limit), CRUD Album/Song & Sharing API, kết nối Frontend.
- **Phase 3:** Cloud Storage Pipeline trên Block Volume (`music/`, `covers/embedded/`, `covers/manual/`, `temp/`, `quarantine/`, `trash/`), kiểm tra định dạng thật (magic bytes), lưu tên UUID, kiểm tra SHA-256 và trích xuất `music-metadata`.
- **Phase 4:** Tích hợp HTML5 Audio API & Authenticated HTTP Range Streaming (`206 Partial Content`) cho Member và Guest Share Links.
- **Phase 5:** Giao diện Chia sẻ (Share Modal + Guest View), Lịch sử nghe bền vững & Script Backup/Restore 0 USD (PostgreSQL + Storage → Oracle Always Free Object Storage 20GB / tùy chọn tải về PC).
- **Phase 6:** Triển khai Docker Compose + Caddy + DuckDNS + Let's Encrypt trên Oracle Cloud Always Free (Ampere A1 ARM64) & Kiểm thử toàn diện.
