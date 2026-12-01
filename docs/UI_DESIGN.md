# UI Design Specification — My Music

## 1. Design System (Spotify-inspired Dark Mode)

| Token | Hex | Vai trò |
| --- | --- | --- |
| Background Main | `#121212` | Nền nội dung chính |
| Sidebar | `#000000` | Thanh điều hướng bên trái (Desktop/Tablet) |
| Surface / Card | `#181818` | Card, bảng, modal, thanh player |
| Card Hover | `#242424` | Trạng thái hover, input, active nav item |
| Primary Accent | `#1DB954` | Nút chính, trạng thái đang phát, active controls |
| Primary Text | `#FFFFFF` | Tiêu đề, nội dung chính |
| Secondary Text | `#B3B3B3` | Nghệ sĩ, metadata, mô tả phụ |

- **Typography:** `Inter` (fallback system sans-serif), sử dụng `tabular-nums` cho thời lượng và tiến trình phát nhạc.
- **Bo góc:** `rounded-lg` (8px) cho thumbnail/input, `rounded-xl` (12px) cho card nhỏ, `rounded-2xl` (16px) cho section/modal, `rounded-full` cho nút hành động chính.
- **Animation:** Tối giản, chỉ dùng chuyển tiếp màu/scale nhẹ cho hover/active.

## 2. Responsive Layout Architecture

| Breakpoint | Mục tiêu | Bố cục |
| --- | --- | --- |
| `>= 1024px` (Desktop: `1440px`, `1024px`) | PC / Laptop | Sidebar trái đầy đủ (`252px`) + Main Content (`max-w-[1440px]`) + Bottom Player cố định (`88px`) |
| `768px – 1023px` (Tablet: `768px`) | Tablet | Sidebar thu gọn dạng icon rail (`76px`) + Main Content + Bottom Player cố định (`88px`) |
| `< 768px` (Mobile: `390px`, `360px`) | Điện thoại | Ẩn Sidebar, dùng Bottom Navigation (`60px`) + Floating Mini Player ngay phía trên + Full-screen Mobile Player khi nhấn mở |

## 3. Component States

- **Hover & Active States:** Mọi nút điều hướng, hàng bài hát, album card đều có phản hồi trực quan rõ ràng.
- **Modals:** `AlbumModal` (tạo/sửa album), `EditSongModal` (sửa bài hát/chuyển album), `ConfirmModal` (xác nhận xóa).
- **Toast Notifications:** Hiển thị góc trên bên phải (`top-20 right-4`), tự động ẩn sau 3.8 giây, không che nút hành động phía dưới hay Bottom Player.
- **Empty States:** Có thông báo và nút CTA rõ ràng trên Songs, Search, Albums, Album Detail và Queue Drawer.
- **Artwork Safety:** Sử dụng SVG Data-URI sinh động theo phong cách âm nhạc cho dữ liệu mẫu, đảm bảo 0 ảnh lỗi ngay cả khi ngoại tuyến.

## 4. Trang Tài khoản (Profile), Cá nhân hóa & Admin (Đã triển khai Phase 1)

- **ProfilePage (chuẩn Spotify):** Hero gradient chuyển màu liền mạch xuống `#121212`, Avatar tròn lớn có bóng đổ (hỗ trợ tải ảnh đại diện tùy chỉnh), tên hiển thị đậm cỡ lớn, dòng thống kê gọn, Action Bar (`Chỉnh sửa hồ sơ` + menu `...`), card tròn cho **Nghệ sĩ nghe nhiều nhất**, danh sách đánh số cho **Bài hát nghe nhiều nhất**, và card vuông cho **Album cá nhân**.
- **Header Account Menu:** Nút Avatar tròn góc trên phải mở menu (`Hồ sơ`, `Cài đặt`, `Quản trị Admin` nếu là Admin, `Đăng xuất`).
- **Cá nhân hóa theo user:** Màu chủ đạo động (`--user-accent`, 6 preset), chế độ danh sách gọn (`Compact Mode`), và cài đặt phát nhạc riêng.
- **LoginPage & AdminPage:** Không có nút tự đăng ký công khai; chỉ Admin thấy và truy cập trang Quản trị (Thùng rác xóa vĩnh viễn + Cấp/Thu hồi tài khoản).

## 5. Bổ sung UI dự kiến cho Cloud & Sharing (Kế hoạch Phase 2+)

- **Share Modal:** Tạo link chia sẻ cho bài hát hoặc album, chọn thời hạn hết hạn, sao chép link và quản lý/thu hồi link đã chia sẻ.
- **Guest Share View (`/share/:token`):** Giao diện nghe nhạc chỉ đọc dành cho khách truy cập link chia sẻ hợp lệ (không cần đăng nhập, không truy cập được thư viện riêng tư).
- **Settings (Cloud Server Info):** Cập nhật mục Thông tin máy chủ hiển thị trạng thái kết nối Cloud Server (`HTTPS`), dung lượng Block Volume và lịch sử Backup thay vì thông tin LAN PC.
