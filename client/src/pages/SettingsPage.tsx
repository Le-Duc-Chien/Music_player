import React, { useEffect, useState } from 'react';
import {
  Moon,
  Sliders,
  HardDrive,
  Server,
  ShieldCheck,
  Database,
  UserCog,
  Check,
  Palette,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ACCENT_PRESETS } from '../services/mockUsers';
import type { AudioFormat } from '../types/music';
import { formatFileSize } from '../utils/format';

export function SettingsPage() {
  const { currentUser, updateProfile, updatePreferences } = useAuth();
  const { songs, albums, playbackSettings, updatePlaybackSettings } = useMusic();
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState(currentUser?.displayName ?? '');
  const [bio, setBio] = useState(currentUser?.bio ?? '');
  const [avatarColor, setAvatarColor] = useState(currentUser?.avatarColor ?? '#1DB954');

  useEffect(() => {
    if (!currentUser) return;
    setDisplayName(currentUser.displayName);
    setBio(currentUser.bio);
    setAvatarColor(currentUser.avatarColor);
  }, [currentUser]);

  const currentAccent = currentUser?.preferences.accentColor ?? '#1DB954';
  const compactMode = currentUser?.preferences.compactMode ?? false;

  const totalBytes = songs.reduce((sum, s) => sum + s.fileSize, 0);
  const formats: AudioFormat[] = ['FLAC', 'WAV', 'MP3', 'M4A'];
  const formatBreakdown = formats.map((fmt) => {
    const matching = songs.filter((s) => s.format === fmt);
    const bytes = matching.reduce((sum, s) => sum + s.fileSize, 0);
    return { format: fmt, count: matching.length, bytes };
  });

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ displayName, bio, avatarColor });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white">Cài đặt & Cá nhân hóa</h1>
        <p className="mt-1 text-sm text-[#B3B3B3]">
          Mọi tùy chỉnh bên dưới được lưu riêng cho tài khoản{' '}
          <strong className="text-white">@{currentUser?.username}</strong>.
        </p>
      </div>

      {/* Personal Profile Customization */}
      <section className="rounded-2xl border border-white/10 bg-[#181818] p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#242424]"
            style={{ color: currentAccent }}
          >
            <UserCog className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Hồ sơ tài khoản độc lập</h2>
            <p className="text-xs text-[#B3B3B3]">
              Chỉnh sửa tên hiển thị, khẩu hiệu và màu đại diện của riêng bạn
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
              Tên hiển thị
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--user-accent)]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
              Khẩu hiệu / Ghi chú cá nhân
            </label>
            <input
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Ví dụ: Nhạc chill mỗi tối..."
              className="w-full rounded-xl border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--user-accent)]"
            />
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#B3B3B3]">Màu Avatar</p>
              <div className="flex flex-wrap gap-2">
                {ACCENT_PRESETS.map((preset) => {
                  const selected = avatarColor === preset.hex;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAvatarColor(preset.hex)}
                      title={preset.label}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                        selected ? 'border-white' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-black stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="w-fit rounded-full px-5 py-2 text-xs font-bold text-black transition-opacity hover:opacity-90"
              style={{ backgroundColor: currentAccent }}
            >
              Lưu hồ sơ cá nhân
            </button>
          </div>
        </form>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Appearance & Personal Theme */}
        <section className="rounded-2xl border border-white/5 bg-[#181818] p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#242424]"
              style={{ color: currentAccent }}
            >
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Giao diện cá nhân (Appearance)</h2>
              <p className="text-xs text-[#B3B3B3]">Tùy chỉnh màu chủ đạo & mật độ danh sách</p>
            </div>
          </div>

          {/* Accent Color Picker */}
          <div className="rounded-xl bg-[#121212] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-sm font-semibold text-white">Màu chủ đạo (Accent Color)</p>
              <span className="font-mono text-xs text-[#B3B3B3]">{currentAccent}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {ACCENT_PRESETS.map((preset) => {
                const active = currentAccent.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      updatePreferences({ accentColor: preset.hex });
                      showToast({
                        type: 'success',
                        title: `Đã đổi màu chủ đạo: ${preset.label}`,
                        message: 'Lưu riêng cho tài khoản của bạn.',
                      });
                    }}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 text-[10px] font-medium transition-colors ${
                      active
                        ? 'border-white/40 bg-[#242424] text-white'
                        : 'border-white/5 bg-[#181818] text-[#B3B3B3] hover:border-white/20'
                    }`}
                  >
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full"
                      style={{ backgroundColor: preset.hex }}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-black stroke-[3]" />}
                    </span>
                    <span className="truncate max-w-full">{preset.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Density Toggle */}
          <label className="mt-3 flex cursor-pointer items-center justify-between rounded-xl bg-[#121212] p-3.5">
            <div>
              <p className="text-sm font-semibold text-white">Chế độ danh sách gọn (Compact)</p>
              <p className="text-xs text-[#B3B3B3]">
                Hiển thị nhiều bài hát hơn trên cùng một màn hình
              </p>
            </div>
            <input
              type="checkbox"
              checked={compactMode}
              onChange={(e) => updatePreferences({ compactMode: e.target.checked })}
              className="h-4 w-4"
              style={{ accentColor: currentAccent }}
            />
          </label>

          {/* Dark Mode Status */}
          <div className="mt-3 flex items-center justify-between rounded-xl bg-[#121212] p-3.5">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-[#B3B3B3]" />
              <p className="text-sm font-semibold text-white">Dark Mode</p>
            </div>
            <span
              className="rounded-full px-3 py-1 text-xs font-bold text-black"
              style={{ backgroundColor: currentAccent }}
            >
              Mặc định
            </span>
          </div>
        </section>

        {/* Playback Settings (Per-User) */}
        <section className="rounded-2xl border border-white/5 bg-[#181818] p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#242424]"
              style={{ color: currentAccent }}
            >
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Phát nhạc riêng (Playback)</h2>
              <p className="text-xs text-[#B3B3B3]">Lưu độc lập theo tài khoản hiện tại</p>
            </div>
          </div>

          <div className="space-y-3">
            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#121212] p-3.5">
              <div>
                <p className="text-sm font-semibold text-white">Tự động phát tiếp (Auto Play)</p>
                <p className="text-xs text-[#B3B3B3]">
                  Tự động quay lại đầu danh sách khi phát hết hàng đợi
                </p>
              </div>
              <input
                type="checkbox"
                checked={playbackSettings.autoPlay}
                onChange={(e) => updatePlaybackSettings({ autoPlay: e.target.checked })}
                className="h-4 w-4"
                style={{ accentColor: currentAccent }}
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#121212] p-3.5">
              <div>
                <p className="text-sm font-semibold text-white">Cân bằng âm lượng</p>
                <p className="text-xs text-[#B3B3B3]">
                  Giữ mức âm lượng đồng đều giữa các bài hát
                </p>
              </div>
              <input
                type="checkbox"
                checked={playbackSettings.normalizeVolume}
                onChange={(e) => updatePlaybackSettings({ normalizeVolume: e.target.checked })}
                className="h-4 w-4"
                style={{ accentColor: currentAccent }}
              />
            </label>

            <div className="rounded-xl bg-[#121212] p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-white">Crossfade chuyển bài</p>
                <span className="text-xs font-bold" style={{ color: currentAccent }}>
                  {playbackSettings.crossfadeSeconds} giây
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                value={playbackSettings.crossfadeSeconds}
                onChange={(e) =>
                  updatePlaybackSettings({ crossfadeSeconds: Number(e.target.value) })
                }
                className="w-full"
                style={{ accentColor: currentAccent }}
              />
            </div>
          </div>
        </section>

        {/* Storage Information */}
        <section className="rounded-2xl border border-white/5 bg-[#181818] p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#242424]"
              style={{ color: currentAccent }}
            >
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Lưu trữ thư viện của bạn</h2>
              <p className="text-xs text-[#B3B3B3]">
                {songs.length} bài hát đang hiển thị · {albums.length} album cá nhân
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#121212] p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-[#B3B3B3]">Tổng dung lượng danh sách hiện tại</span>
              <span className="text-lg font-extrabold text-white">
                {formatFileSize(totalBytes)}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {formatBreakdown.map((item) => (
                <div
                  key={item.format}
                  className="rounded-lg border border-white/5 bg-[#181818] p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold" style={{ color: currentAccent }}>
                      {item.format}
                    </span>
                    <span className="text-xs text-[#B3B3B3]">{item.count} file</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-white">
                    {formatFileSize(item.bytes)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Server & Backup Information */}
        <section className="rounded-2xl border border-white/5 bg-[#181818] p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#242424]"
              style={{ color: currentAccent }}
            >
              <Server className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Cloud Server & Sao lưu</h2>
              <p className="text-xs text-[#B3B3B3]">
                Vận hành trên Cloud Server, truy cập qua Internet
              </p>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl bg-[#121212] p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#B3B3B3]">Trạng thái Backend</span>
              <span className="rounded-full bg-[#1DB954]/15 px-2.5 py-0.5 font-semibold text-[#1DB954]">
                Phase 2 · PostgreSQL Connected
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#B3B3B3]">Kiến trúc truy cập</span>
              <span className="font-mono text-white">Cloud Server · HTTPS (Phase 6)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#B3B3B3]">Cơ sở dữ liệu</span>
              <span className="inline-flex items-center gap-1 text-white">
                <Database className="h-3.5 w-3.5" style={{ color: currentAccent }} /> PostgreSQL (Phase 2)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#B3B3B3]">Lưu trữ nhạc</span>
              <span className="inline-flex items-center gap-1" style={{ color: currentAccent }}>
                <ShieldCheck className="h-3.5 w-3.5" /> Cloud Storage (Riêng tư)
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              showToast({
                type: 'info',
                title: 'Sao lưu Cloud (Phase 5)',
                message:
                  'Chức năng sao lưu PostgreSQL & Cloud Storage sẽ được kích hoạt sau khi có Backend.',
              })
            }
            className="mt-4 w-full rounded-full border border-white/15 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
          >
            Kiểm tra cấu hình sao lưu
          </button>
        </section>
      </div>
    </div>
  );
}
