import {
  Home,
  Search,
  Music,
  Disc3,
  ListMusic,
  Heart,
  History,
  Upload,
  Settings,
  Plus,
  Library,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useAuth } from '../contexts/AuthContext';
import type { PageId } from '../types/music';

interface SidebarProps {
  onOpenCreateAlbum: () => void;
}

export function Sidebar({ onOpenCreateAlbum }: SidebarProps) {
  const { currentUser, isAdmin, logout } = useAuth();
  const {
    activePage,
    selectedAlbumId,
    navigateTo,
    openAlbum,
    albums,
    songs,
    playlists,
    favoriteSongs,
    deletedSongs,
  } = useMusic();

  const primaryNav: { id: PageId; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Trang chủ', icon: Home },
    { id: 'search', label: 'Tìm kiếm', icon: Search },
  ];

  const libraryNav: { id: PageId; label: string; icon: typeof Music; count?: number }[] = [
    { id: 'songs', label: 'Bài hát', icon: Music, count: songs.length },
    { id: 'albums', label: 'Album', icon: Disc3, count: albums.length },
    { id: 'playlists', label: 'Playlist', icon: ListMusic, count: playlists.length },
    { id: 'favorites', label: 'Yêu thích', icon: Heart, count: favoriteSongs.length },
    { id: 'history', label: 'Lịch sử nghe', icon: History },
    ...(isAdmin ? [{ id: 'upload' as PageId, label: 'Tải nhạc lên', icon: Upload }] : []),
    { id: 'settings', label: 'Cài đặt', icon: Settings },
    ...(isAdmin
      ? [
          {
            id: 'admin' as PageId,
            label: 'Quản trị (Admin)',
            icon: ShieldCheck,
            count: deletedSongs.length > 0 ? deletedSongs.length : undefined,
          },
        ]
      : []),
  ];

  return (
    <aside className="hidden h-full shrink-0 flex-col border-r border-white/5 bg-black md:flex md:w-[76px] lg:w-[252px]">
      {/* Brand Logo */}
      <div className="flex h-16 items-center justify-center px-3 lg:justify-start lg:px-5">
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-90"
          title="My Music"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-black shadow-md"
            style={{ backgroundColor: 'var(--user-accent)' }}
          >
            <Music className="h-5 w-5 stroke-[2.5]" />
          </span>
          <div className="hidden lg:block">
            <span className="block text-base font-extrabold tracking-tight text-white">
              My Music
            </span>
            <span className="block text-[10px] font-medium tracking-wider text-[#B3B3B3] uppercase">
              Personal Player
            </span>
          </div>
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="space-y-1 px-2.5 lg:px-3" aria-label="Điều hướng chính">
        {primaryNav.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              title={item.label}
              className={`flex w-full items-center justify-center gap-3.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors lg:justify-start ${
                active
                  ? 'bg-[#242424] text-white'
                  : 'text-[#B3B3B3] hover:bg-[#181818] hover:text-white'
              }`}
            >
              <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-[#1DB954]' : ''}`} />
              <span className="hidden truncate lg:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Library Section */}
      <div className="mt-5 flex min-h-0 flex-1 flex-col border-t border-white/10 pt-4">
        <div className="mb-2 flex items-center justify-center px-3 lg:justify-between lg:px-5">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#B3B3B3] uppercase">
            <Library className="h-4 w-4" />
            <span className="hidden lg:inline">Thư viện của bạn</span>
          </div>
          <button
            type="button"
            onClick={onOpenCreateAlbum}
            title="Tạo album mới"
            className="hidden rounded-full p-1 text-[#B3B3B3] transition-colors hover:bg-[#242424] hover:text-white lg:inline-flex"
            aria-label="Tạo album mới"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-1 px-2.5 lg:px-3" aria-label="Thư viện">
          {libraryNav.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                title={item.label}
                className={`flex w-full items-center justify-center gap-3.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors lg:justify-between ${
                  active
                    ? 'bg-[#242424] text-white'
                    : 'text-[#B3B3B3] hover:bg-[#181818] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3.5 truncate">
                  <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-[#1DB954]' : ''}`} />
                  <span className="hidden truncate lg:inline">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="hidden rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-[#B3B3B3] lg:inline">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Scrollable Album Quick List */}
        <div className="mt-4 flex min-h-0 flex-1 flex-col border-t border-white/10 pt-3">
          <div className="mb-2 hidden items-center justify-between px-5 lg:flex">
            <span className="text-[11px] font-semibold tracking-wider text-[#727272] uppercase">
              Danh sách album
            </span>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-4 lg:px-3">
            {albums.map((album) => {
              const count = songs.filter((s) => s.albumId === album.id).length;
              const isSelected = activePage === 'album-detail' && selectedAlbumId === album.id;
              return (
                <button
                  key={album.id}
                  type="button"
                  onClick={() => openAlbum(album.id)}
                  title={`${album.name} (${count} bài hát)`}
                  className={`flex w-full items-center justify-center gap-3 rounded-lg p-1.5 text-left transition-colors lg:justify-start lg:px-2 lg:py-1.5 ${
                    isSelected
                      ? 'bg-[#242424] text-white'
                      : 'text-[#B3B3B3] hover:bg-[#181818] hover:text-white'
                  }`}
                >
                  <img
                    src={album.coverUrl}
                    alt={album.name}
                    className="h-9 w-9 shrink-0 rounded-md object-cover"
                  />
                  <div className="hidden min-w-0 flex-1 lg:block">
                    <p
                      className={`truncate text-sm font-medium ${
                        isSelected ? 'text-[#1DB954]' : 'text-white'
                      }`}
                    >
                      {album.name}
                    </p>
                    <p className="truncate text-xs text-[#B3B3B3]">{count} bài hát</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Logged-in User Footer (Clickable to open Spotify-style Profile) */}
        {currentUser && (
          <div className="border-t border-white/10 p-2.5 lg:px-3">
            <div className="flex items-center justify-center gap-2 rounded-xl bg-[#121212] p-1.5 lg:justify-between">
              <button
                type="button"
                onClick={() => navigateTo('profile')}
                className="flex min-w-0 flex-1 items-center justify-center gap-2.5 rounded-lg p-1 text-left transition-colors hover:bg-white/5 lg:justify-start"
                title={`Xem hồ sơ ${currentUser.displayName}`}
              >
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.displayName}
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-black"
                    style={{ backgroundColor: currentUser.avatarColor }}
                  >
                    {currentUser.displayName.charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="hidden min-w-0 lg:block">
                  <p className="truncate text-xs font-bold text-white">
                    {currentUser.displayName}
                  </p>
                  <p
                    className="truncate text-[10px] font-semibold uppercase"
                    style={{ color: 'var(--user-accent)' }}
                  >
                    {currentUser.role === 'admin' ? 'Admin' : 'Xem hồ sơ'}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={logout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="hidden rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
