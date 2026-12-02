import { useEffect, useRef, useState } from 'react';
import {
  Search,
  Upload,
  Settings,
  X,
  Music,
  ShieldCheck,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useAuth } from '../contexts/AuthContext';

export function Header() {
  const { currentUser, isAdmin, logout } = useAuth();
  const {
    activePage,
    globalSearchQuery,
    setGlobalSearchQuery,
    navigateTo,
    deletedSongs,
  } = useMusic();

  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isAccountMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setIsAccountMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isAccountMenuOpen]);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/5 bg-[#121212]/90 px-4 backdrop-blur-md md:px-6">
      {/* Mobile Brand + Search */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className="flex shrink-0 items-center gap-2 md:hidden"
          aria-label="My Music Trang chủ"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg text-black"
            style={{ backgroundColor: 'var(--user-accent)' }}
          >
            <Music className="h-4 w-4 stroke-[2.5]" />
          </span>
        </button>

        {/* Global Search Input */}
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#B3B3B3]" />
          <input
            type="text"
            value={globalSearchQuery}
            onFocus={() => {
              if (activePage !== 'search' && activePage !== 'songs') {
                navigateTo('search');
              }
            }}
            onChange={(e) => {
              setGlobalSearchQuery(e.target.value);
              if (activePage !== 'search' && activePage !== 'songs') {
                navigateTo('search');
              }
            }}
            placeholder="Bạn muốn phát nội dung gì?"
            className="w-full rounded-full border border-transparent bg-[#242424] py-2 pr-9 pl-10 text-sm text-white placeholder-[#B3B3B3] outline-none transition-colors focus:border-white/25 focus:bg-[#2a2a2a]"
          />
          {globalSearchQuery && (
            <button
              type="button"
              onClick={() => setGlobalSearchQuery('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
              aria-label="Xóa tìm kiếm"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex shrink-0 items-center gap-2">
        {isAdmin && (
          <button
            type="button"
            onClick={() => navigateTo('upload')}
            className="hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-black transition-opacity hover:opacity-90 sm:inline-flex"
            style={{ backgroundColor: 'var(--user-accent)' }}
          >
            <Upload className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Tải nhạc</span>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => navigateTo('admin')}
            title="Trang Quản trị (Admin)"
            aria-label="Trang Quản trị Admin"
            className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              activePage === 'admin'
                ? 'border-[#1DB954] bg-[#1DB954]/15 text-[#1DB954]'
                : 'border-white/10 bg-[#181818] text-[#B3B3B3] hover:bg-[#242424] hover:text-white'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            {deletedSongs.length > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-black">
                {deletedSongs.length}
              </span>
            )}
          </button>
        )}

        {/* Spotify-style Circular Account Avatar Menu */}
        {currentUser && (
          <div className="relative" ref={accountMenuRef}>
            <button
              type="button"
              onClick={() => setIsAccountMenuOpen((prev) => !prev)}
              title={`${currentUser.displayName} (@${currentUser.username})`}
              aria-label="Menu tài khoản"
              className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 transition-transform hover:scale-105 ${
                activePage === 'profile' || isAccountMenuOpen
                  ? 'border-white'
                  : 'border-[#282828]'
              }`}
            >
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span
                  className="flex h-full w-full items-center justify-center text-xs font-extrabold text-black"
                  style={{ backgroundColor: currentUser.avatarColor }}
                >
                  {currentUser.displayName.charAt(0).toUpperCase()}
                </span>
              )}
            </button>

            {isAccountMenuOpen && (
              <div className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-xl border border-white/10 bg-[#282828] p-1.5 shadow-2xl">
                <div className="border-b border-white/10 px-3 py-2.5">
                  <p className="truncate text-sm font-bold text-white">
                    {currentUser.displayName}
                  </p>
                  <p className="truncate font-mono text-[11px] text-[#B3B3B3]">
                    @{currentUser.username} · {isAdmin ? 'Admin' : 'Người dùng'}
                  </p>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      navigateTo('profile');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                  >
                    <UserIcon className="h-4 w-4 text-[#B3B3B3]" />
                    <span>Hồ sơ (Profile)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      navigateTo('settings');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Settings className="h-4 w-4 text-[#B3B3B3]" />
                    <span>Cài đặt</span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountMenuOpen(false);
                        navigateTo('admin');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#1DB954] hover:bg-white/10"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Quản trị (Admin)</span>
                    </button>
                  )}
                </div>

                <div className="border-t border-white/10 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                  >
                    <LogOut className="h-4 w-4 text-[#B3B3B3]" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
