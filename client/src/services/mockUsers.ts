import type { AuthUser, UserPreferences } from '../types/music';

export interface MockUserAccount extends AuthUser {
  password: string;
}

export const ACCENT_PRESETS = [
  { id: 'emerald', label: 'Spotify Green', hex: '#1DB954' },
  { id: 'blue', label: 'Electric Blue', hex: '#3B82F6' },
  { id: 'purple', label: 'Neon Purple', hex: '#A855F7' },
  { id: 'orange', label: 'Sunset Orange', hex: '#F97316' },
  { id: 'rose', label: 'Crimson Rose', hex: '#F43F5E' },
  { id: 'cyan', label: 'Cyber Cyan', hex: '#06B6D4' },
];

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  accentColor: '#1DB954',
  compactMode: false,
  playbackSettings: {
    autoPlay: true,
    crossfadeSeconds: 0,
    normalizeVolume: true,
    highQualityStreaming: true,
  },
};

export const MOCK_USER_ACCOUNTS: MockUserAccount[] = [
  {
    id: 'user-admin',
    username: 'admin',
    password: 'admin123',
    displayName: 'Quản trị viên',
    bio: 'Quản lý kho nhạc gia đình & máy chủ nội bộ',
    role: 'admin',
    avatarColor: '#1DB954',
    description: 'Toàn quyền hệ thống, xem trang Admin, khôi phục và xóa vĩnh viễn file nhạc.',
    preferences: {
      accentColor: '#1DB954',
      compactMode: false,
      playbackSettings: {
        autoPlay: true,
        crossfadeSeconds: 2,
        normalizeVolume: true,
        highQualityStreaming: true,
      },
    },
  },
  {
    id: 'user-member',
    username: 'user',
    password: 'user123',
    displayName: 'Minh Anh',
    bio: 'Chill Lo-Fi & Acoustic mỗi tối',
    role: 'user',
    avatarColor: '#3B82F6',
    description: 'Tài khoản độc lập 1: tự tùy chỉnh giao diện, album riêng, xóa bài dưới dạng ẩn.',
    preferences: {
      accentColor: '#3B82F6',
      compactMode: false,
      playbackSettings: {
        autoPlay: true,
        crossfadeSeconds: 0,
        normalizeVolume: true,
        highQualityStreaming: true,
      },
    },
  },
  {
    id: 'user-member-2',
    username: 'user2',
    password: 'user123',
    displayName: 'Hoàng Nam',
    bio: 'Synthwave & Jazz tập trung làm việc',
    role: 'user',
    avatarColor: '#A855F7',
    description: 'Tài khoản độc lập 2: không gian nghe nhạc, màu sắc & album hoàn toàn tách biệt.',
    preferences: {
      accentColor: '#A855F7',
      compactMode: true,
      playbackSettings: {
        autoPlay: false,
        crossfadeSeconds: 4,
        normalizeVolume: false,
        highQualityStreaming: true,
      },
    },
  },
];
