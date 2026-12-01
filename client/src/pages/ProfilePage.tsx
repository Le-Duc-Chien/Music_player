import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  MoreHorizontal,
  Pencil,
  Play,
  Pause,
  Heart,
  Sliders,
  Copy,
  LogOut,
  Check,
  Trash2,
  User as UserIcon,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useMusic } from '../hooks/useMusic';
import { useToast } from '../contexts/ToastContext';
import { ACCENT_PRESETS } from '../services/mockUsers';
import { Modal } from '../components/Modal';
import { formatDuration } from '../utils/format';

export function ProfilePage() {
  const { currentUser, isAdmin, updateProfile, updatePreferences, logout } = useAuth();
  const {
    songs,
    albums,
    likedSongIds,
    toggleLikeSong,
    currentSong,
    isPlaying,
    playSong,
    playAlbum,
    togglePlay,
    openAlbum,
    navigateTo,
    getAlbumById,
  } = useMusic();
  const { showToast } = useToast();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit modal state
  const [editName, setEditName] = useState(currentUser?.displayName ?? '');
  const [editBio, setEditBio] = useState(currentUser?.bio ?? '');
  const [editAvatarColor, setEditAvatarColor] = useState(currentUser?.avatarColor ?? '#1DB954');
  const [editAccentColor, setEditAccentColor] = useState(
    currentUser?.preferences.accentColor ?? '#1DB954'
  );
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null | undefined>(
    currentUser?.avatarUrl
  );

  // Close `...` menu on outside click
  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen]);

  const accent = currentUser?.preferences.accentColor ?? '#1DB954';
  const heroTint = currentUser?.avatarColor ?? accent;

  // Derive Top Artists from current user's visible songs
  const topArtists = useMemo(() => {
    const map = new Map<
      string,
      { name: string; playCount: number; songIds: string[]; coverUrl: string }
    >();
    songs.forEach((song) => {
      const existing = map.get(song.artist);
      if (existing) {
        existing.playCount += song.playCount;
        existing.songIds.push(song.id);
      } else {
        map.set(song.artist, {
          name: song.artist,
          playCount: song.playCount,
          songIds: [song.id],
          coverUrl: song.coverUrl,
        });
      }
    });
    return [...map.values()].sort((a, b) => b.playCount - a.playCount).slice(0, 6);
  }, [songs]);

  // Derive Top Tracks (sorted by playCount desc)
  const topTracks = useMemo(() => {
    return [...songs].sort((a, b) => b.playCount - a.playCount).slice(0, 5);
  }, [songs]);

  // Liked Songs
  const likedSongs = useMemo(
    () => songs.filter((s) => likedSongIds.includes(s.id)),
    [likedSongIds, songs]
  );

  if (!currentUser) return null;

  const openEditModal = () => {
    setEditName(currentUser.displayName);
    setEditBio(currentUser.bio);
    setEditAvatarColor(currentUser.avatarColor);
    setEditAccentColor(currentUser.preferences.accentColor);
    setEditAvatarUrl(currentUser.avatarUrl);
    setIsMenuOpen(false);
    setIsEditOpen(true);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      displayName: editName,
      bio: editBio,
      avatarColor: editAvatarColor,
      avatarUrl: editAvatarUrl,
    });
    if (editAccentColor !== currentUser.preferences.accentColor) {
      updatePreferences({ accentColor: editAccentColor });
    }
    setIsEditOpen(false);
  };

  const handleCopyUsername = () => {
    setIsMenuOpen(false);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(`@${currentUser.username}`).catch(() => {});
    }
    showToast({
      type: 'info',
      title: `Đã sao chép @${currentUser.username}`,
    });
  };

  return (
    <div className="-mx-4 -mt-5 sm:-mx-6">
      {/* Seamless Spotify-style Profile Hero + Action Bar Bleed */}
      <section
        className="px-4 pt-8 pb-6 sm:px-8 sm:pt-10"
        style={{
          background: `linear-gradient(180deg, ${heroTint}66 0%, ${heroTint}24 58%, #121212 100%)`,
        }}
      >
        <div className="mx-auto max-w-[1440px]">
          <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:items-end sm:text-left">
            {/* Large Circular Avatar (Spotify signature circle + soft drop shadow) */}
            <button
              type="button"
              onClick={openEditModal}
              className="group relative flex h-36 w-36 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#282828] shadow-[0_12px_40px_rgba(0,0,0,0.6)] transition-transform hover:scale-[1.02] sm:h-44 sm:w-44 lg:h-52 lg:w-52"
              aria-label="Chỉnh sửa ảnh đại diện"
            >
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center text-5xl font-black text-black sm:text-6xl lg:text-7xl"
                  style={{ backgroundColor: currentUser.avatarColor }}
                >
                  {currentUser.displayName.charAt(0).toUpperCase()}
                </div>
              )}

              {/* Spotify Hover Overlay */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/65 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-7 w-7" />
                <span className="text-xs font-semibold">Chọn ảnh</span>
              </div>
            </button>

            {/* Profile Info */}
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex items-center justify-center gap-2 sm:justify-start">
                <span className="text-xs font-semibold text-white">Hồ sơ</span>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-0.5 text-[10px] font-bold text-[#1DB954] uppercase">
                    <ShieldCheck className="h-3 w-3" />
                    Admin
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={openEditModal}
                className="mt-1.5 block max-w-full text-center sm:text-left"
                title="Nhấn để chỉnh sửa hồ sơ"
              >
                <h1 className="break-words text-3xl font-black tracking-tight text-white hover:underline sm:text-5xl lg:text-6xl">
                  {currentUser.displayName}
                </h1>
              </button>

              {currentUser.bio && (
                <p className="mt-2 max-w-2xl text-sm text-white/75">{currentUser.bio}</p>
              )}

              {/* Compact Spotify Stats Row */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:justify-start sm:text-sm">
                <span className="text-white/70">{albums.length} Album cá nhân</span>
                <span className="text-white/50">•</span>
                <span className="font-semibold text-white">{songs.length} Bài hát</span>
                <span className="text-white/50">•</span>
                <span className="text-white/70">{likedSongs.length} Yêu thích</span>
                <span className="text-white/50">•</span>
                <span className="font-mono text-white/70">@{currentUser.username}</span>
              </div>
            </div>
          </div>

          {/* Spotify Action Bar (Directly below Hero, inside the seamless fade) */}
          <div className="mt-7 flex items-center justify-center gap-4 sm:justify-start">
            <button
              type="button"
              onClick={openEditModal}
              className="rounded-full border border-white/30 bg-transparent px-5 py-2 text-xs font-bold text-white transition-colors hover:border-white hover:bg-white/5"
            >
              Chỉnh sửa hồ sơ
            </button>

            {/* Three-dot More Options Menu */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIsMenuOpen((prev) => !prev)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Tùy chọn hồ sơ"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>

              {isMenuOpen && (
                <div className="absolute left-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-white/10 bg-[#282828] p-1.5 text-sm shadow-2xl">
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Pencil className="h-4 w-4 text-[#B3B3B3]" />
                    <span>Chỉnh sửa hồ sơ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigateTo('settings');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Sliders className="h-4 w-4 text-[#B3B3B3]" />
                    <span>Cài đặt & Cá nhân hóa</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyUsername}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Copy className="h-4 w-4 text-[#B3B3B3]" />
                    <span>Sao chép @{currentUser.username}</span>
                  </button>
                  <div className="my-1 border-t border-white/10" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-300 hover:bg-rose-500/15"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Profile Content Sections */}
      <div className="mx-auto max-w-[1440px] space-y-10 px-4 pt-4 sm:px-8">
        {/* 1. Top Artists (Circular cards — Spotify shape grammar for artists/people) */}
        <section>
          <div className="mb-4 flex items-end justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">Nghệ sĩ nghe nhiều nhất</h2>
              <p className="mt-0.5 text-xs text-[#B3B3B3]">Chỉ hiển thị với riêng bạn</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {topArtists.map((artist) => (
              <div
                key={artist.name}
                onClick={() => playSong(artist.songIds[0], artist.songIds)}
                className="group cursor-pointer rounded-xl bg-[#181818]/60 p-3.5 transition-colors hover:bg-[#242424]"
              >
                <div className="relative mb-3 aspect-square overflow-hidden rounded-full bg-[#282828] shadow-lg">
                  <img
                    src={artist.coverUrl}
                    alt={artist.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playSong(artist.songIds[0], artist.songIds);
                    }}
                    aria-label={`Phát nhạc của ${artist.name}`}
                    className="absolute right-2 bottom-2 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full text-black opacity-0 shadow-xl transition-all group-hover:translate-y-0 group-hover:opacity-100"
                    style={{ backgroundColor: accent }}
                  >
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  </button>
                </div>
                <p className="truncate text-sm font-bold text-white">{artist.name}</p>
                <p className="mt-0.5 truncate text-xs text-[#B3B3B3]">
                  Nghệ sĩ · {artist.songIds.length} bài
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Top Tracks (Spotify numbered list) */}
        <section>
          <div className="mb-4 flex items-end justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">Bài hát nghe nhiều nhất</h2>
              <p className="mt-0.5 text-xs text-[#B3B3B3]">Dựa trên lịch sử nghe của bạn</p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('songs')}
              className="text-xs font-bold text-[#B3B3B3] hover:text-white hover:underline"
            >
              Hiện tất cả
            </button>
          </div>

          <div className="space-y-1">
            {topTracks.map((song, idx) => {
              const isCurrent = currentSong?.id === song.id;
              const isLiked = likedSongIds.includes(song.id);
              const album = getAlbumById(song.albumId);
              const queueOrder = topTracks.map((s) => s.id);

              return (
                <div
                  key={song.id}
                  onClick={() => (isCurrent ? togglePlay() : playSong(song.id, queueOrder))}
                  className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-[#242424]"
                >
                  <div className="flex w-6 shrink-0 items-center justify-center text-sm text-[#B3B3B3]">
                    {isCurrent && isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" style={{ color: accent }} />
                    ) : (
                      <>
                        <span className="group-hover:hidden tabular-nums">{idx + 1}</span>
                        <Play className="hidden h-4 w-4 fill-white text-white group-hover:block" />
                      </>
                    )}
                  </div>

                  <img
                    src={song.coverUrl}
                    alt={song.title}
                    className="h-10 w-10 shrink-0 rounded-md object-cover"
                  />

                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-sm font-semibold"
                      style={{ color: isCurrent ? accent : '#FFFFFF' }}
                    >
                      {song.title}
                    </p>
                    <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
                  </div>

                  <span className="hidden max-w-[180px] truncate text-xs text-[#B3B3B3] md:inline">
                    {album?.name ?? 'Chưa có album'}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLikeSong(song.id);
                    }}
                    aria-label={isLiked ? 'Bỏ yêu thích' : 'Yêu thích'}
                    className={`rounded-full p-1.5 transition-colors hover:bg-white/10 ${
                      isLiked ? 'text-rose-400' : 'text-[#B3B3B3] opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                  </button>

                  <span className="w-11 text-right text-xs tabular-nums text-[#B3B3B3]">
                    {formatDuration(song.duration)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. Personal Albums / Playlists (Square cards matching Spotify's Public Playlists grid) */}
        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-xl font-bold text-white">Album cá nhân</h2>
            {albums.length > 6 && (
              <button
                type="button"
                onClick={() => navigateTo('albums')}
                className="text-xs font-bold text-[#B3B3B3] hover:text-white hover:underline"
              >
                Hiện tất cả
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {albums.slice(0, 6).map((album) => {
              const count = songs.filter((s) => s.albumId === album.id).length;
              return (
                <div
                  key={album.id}
                  onClick={() => openAlbum(album.id)}
                  className="group cursor-pointer rounded-xl bg-[#181818]/60 p-3.5 transition-colors hover:bg-[#242424]"
                >
                  <div className="relative mb-3 aspect-square overflow-hidden rounded-lg bg-[#282828] shadow-lg">
                    <img
                      src={album.coverUrl}
                      alt={album.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playAlbum(album.id);
                      }}
                      aria-label={`Phát album ${album.name}`}
                      className="absolute right-2.5 bottom-2.5 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full text-black opacity-0 shadow-xl transition-all group-hover:translate-y-0 group-hover:opacity-100"
                      style={{ backgroundColor: accent }}
                    >
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </button>
                  </div>
                  <p className="truncate text-sm font-bold text-white">{album.name}</p>
                  <p className="mt-0.5 truncate text-xs text-[#B3B3B3]">
                    Bởi {currentUser.displayName} · {count} bài
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Liked Songs */}
        {likedSongs.length > 0 && (
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">
                Bài hát đã thích ({likedSongs.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {likedSongs.map((song) => (
                <div
                  key={song.id}
                  onClick={() => playSong(song.id)}
                  className="group flex cursor-pointer items-center gap-3 rounded-xl bg-[#181818] p-2.5 transition-colors hover:bg-[#242424]"
                >
                  <img
                    src={song.coverUrl}
                    alt={song.title}
                    className="h-12 w-12 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{song.title}</p>
                    <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
                  </div>
                  <Heart className="h-4 w-4 shrink-0 fill-rose-400 text-rose-400" />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Spotify-style Edit Profile Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title="Chi tiết hồ sơ"
        subtitle="Tùy chỉnh ảnh đại diện, tên hiển thị và màu chủ đạo của riêng bạn."
      >
        <form onSubmit={handleSaveEdit} className="space-y-5">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            {/* Circular Avatar Editor */}
            <div className="flex flex-col items-center gap-2">
              <div className="group relative h-32 w-32 overflow-hidden rounded-full bg-[#282828] shadow-xl">
                {editAvatarUrl ? (
                  <img
                    src={editAvatarUrl}
                    alt="Preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center text-4xl font-black text-black"
                    style={{ backgroundColor: editAvatarColor }}
                  >
                    {editName.trim() ? (
                      editName.trim().charAt(0).toUpperCase()
                    ) : (
                      <UserIcon className="h-10 w-10" />
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/65 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <Camera className="h-5 w-5" />
                  <span>Chọn ảnh</span>
                </button>
              </div>
              <input
                ref={avatarFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="font-semibold text-[#1DB954] hover:underline"
                >
                  Tải ảnh lên
                </button>
                {editAvatarUrl && (
                  <button
                    type="button"
                    onClick={() => setEditAvatarUrl(null)}
                    className="inline-flex items-center gap-0.5 text-rose-400 hover:underline"
                  >
                    <Trash2 className="h-3 w-3" /> Xóa ảnh
                  </button>
                )}
              </div>
            </div>

            {/* Name & Bio */}
            <div className="w-full flex-1 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--user-accent)]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
                  Giới thiệu ngắn
                </label>
                <input
                  type="text"
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Khẩu hiệu hoặc gu âm nhạc của bạn..."
                  className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--user-accent)]"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#B3B3B3]">
                  Màu chủ đạo & nền hồ sơ
                </p>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((preset) => {
                    const selected = editAccentColor === preset.hex;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setEditAccentColor(preset.hex);
                          setEditAvatarColor(preset.hex);
                        }}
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
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => setIsEditOpen(false)}
              className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/10"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-full px-6 py-2 text-sm font-bold text-black transition-opacity hover:opacity-90"
              style={{ backgroundColor: editAccentColor }}
            >
              Lưu
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
