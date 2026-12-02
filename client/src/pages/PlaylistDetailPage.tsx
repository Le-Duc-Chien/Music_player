import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Clock3,
  GripVertical,
  Heart,
  ListPlus,
  Music,
  Pause,
  Pencil,
  Play,
  Share2,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import type { Playlist, Song } from '../types/music';
import { formatDateShort, formatDuration, formatTotalDuration } from '../utils/format';

interface PlaylistDetailPageProps {
  onEditPlaylist: (playlist: Playlist) => void;
  onDeletePlaylist: (playlist: Playlist) => void;
  onSharePlaylist: (playlist: Playlist) => void;
  onShareSong: (song: Song) => void;
}

export function PlaylistDetailPage({
  onEditPlaylist,
  onDeletePlaylist,
  onSharePlaylist,
  onShareSong,
}: PlaylistDetailPageProps) {
  const {
    selectedPlaylistId,
    getPlaylistById,
    getSongsByPlaylist,
    navigateTo,
    currentSong,
    isPlaying,
    likedSongIds,
    toggleLikeSong,
    playSong,
    playPlaylist,
    addPlaylistToQueue,
    togglePlay,
    addToQueue,
    removeSongFromPlaylist,
    reorderPlaylistSongs,
  } = useMusic();

  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const playlist = getPlaylistById(selectedPlaylistId);

  if (!playlist) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-20 text-center">
        <p className="text-lg font-bold text-white">Không tìm thấy playlist</p>
        <button
          type="button"
          onClick={() => navigateTo('playlists')}
          className="mt-4 rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
        >
          Quay lại danh sách playlist
        </button>
      </div>
    );
  }

  const plSongs = getSongsByPlaylist(playlist.id);
  const totalSeconds = plSongs.reduce((acc, s) => acc + s.duration, 0);
  const queueOrder = plSongs.map((s) => s.id);

  const moveTrack = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= queueOrder.length || fromIdx === toIdx) return;
    const next = [...queueOrder];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void reorderPlaylistSongs(playlist.id, next);
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigateTo('playlists')}
        className="inline-flex items-center gap-2 rounded-full bg-[#181818] px-3.5 py-1.5 text-xs font-semibold text-[#B3B3B3] transition-colors hover:bg-[#242424] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Tất cả playlist</span>
      </button>

      {/* Playlist Hero */}
      <section
        className="overflow-hidden rounded-2xl border border-white/10 p-5 sm:p-7"
        style={{
          background: `linear-gradient(135deg, ${playlist.accentColor}44 0%, #181818 65%, #121212 100%)`,
        }}
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
          <div className="h-44 w-44 shrink-0 overflow-hidden rounded-xl bg-[#242424] shadow-2xl sm:h-52 sm:w-52">
            <img
              src={playlist.coverUrl}
              alt={playlist.name}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1">
            <span className="text-xs font-bold tracking-widest text-[#B3B3B3] uppercase">
              Playlist cá nhân
            </span>
            <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {playlist.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#B3B3B3]">
              {playlist.description || 'Chưa có mô tả cho playlist này.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-medium text-[#B3B3B3]">
              <span className="font-semibold text-white">{plSongs.length} bài hát</span>
              <span>•</span>
              <span>{formatTotalDuration(totalSeconds)}</span>
              <span>•</span>
              <span>Cập nhật {formatDateShort(playlist.updatedAt)}</span>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => playPlaylist(playlist.id, false)}
            disabled={plSongs.length === 0}
            className="inline-flex items-center gap-2 rounded-full bg-[#1DB954] px-6 py-2.5 text-sm font-bold text-black shadow-lg transition-transform hover:scale-[1.02] hover:bg-[#1ed760] disabled:opacity-40"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Phát playlist</span>
          </button>

          <button
            type="button"
            onClick={() => playPlaylist(playlist.id, true)}
            disabled={plSongs.length === 0}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-40"
          >
            <Shuffle className="h-4 w-4" />
            <span>Phát ngẫu nhiên</span>
          </button>

          <button
            type="button"
            onClick={() => addPlaylistToQueue(playlist.id)}
            disabled={plSongs.length === 0}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-40"
          >
            <ListPlus className="h-4 w-4" />
            <span>Thêm vào hàng đợi</span>
          </button>

          <button
            type="button"
            onClick={() => onSharePlaylist(playlist)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
          >
            <Share2 className="h-4 w-4" />
            <span>Chia sẻ</span>
          </button>

          <button
            type="button"
            onClick={() => onEditPlaylist(playlist)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
          >
            <Pencil className="h-4 w-4" />
            <span>Sửa</span>
          </button>

          <button
            type="button"
            onClick={() => onDeletePlaylist(playlist)}
            className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
          >
            <Trash2 className="h-4 w-4" />
            <span>Xóa</span>
          </button>
        </div>
      </section>

      {/* Song List with Reorder */}
      {plSongs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-14 text-center">
          <Music className="mb-3 h-10 w-10 text-[#727272]" />
          <h2 className="text-base font-bold text-white">Playlist này chưa có bài hát nào</h2>
          <p className="mt-1 max-w-sm text-sm text-[#B3B3B3]">
            Vào mục Bài hát và nhấn nút thêm vào Playlist để thêm nhạc vào đây.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('songs')}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
          >
            <span>Khám phá kho nhạc</span>
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-[#181818]">
          <div className="hidden grid-cols-[56px_minmax(0,2fr)_80px_190px] items-center gap-3 border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase md:grid">
            <span className="text-center">#</span>
            <span>Bài hát (kéo thả hoặc dùng mũi tên để sắp xếp)</span>
            <span className="flex justify-end">
              <Clock3 className="h-3.5 w-3.5" />
            </span>
            <span className="text-right">Thao tác</span>
          </div>

          <div className="divide-y divide-white/5">
            {plSongs.map((song, idx) => {
              const isCurrent = currentSong?.id === song.id;
              const isLiked = likedSongIds.includes(song.id);
              return (
                <div
                  key={song.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) {
                      moveTrack(dragIndex, idx);
                    }
                    setDragIndex(null);
                  }}
                  className={`group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[#242424] md:grid md:grid-cols-[56px_minmax(0,2fr)_80px_190px] md:px-4 ${
                    isCurrent ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <div className="hidden items-center justify-center gap-1 md:flex">
                    <GripVertical className="h-4 w-4 cursor-grab text-[#727272]" />
                    <button
                      type="button"
                      onClick={() =>
                        isCurrent ? togglePlay() : playSong(song.id, queueOrder)
                      }
                      className="flex h-7 w-7 items-center justify-center text-sm text-[#B3B3B3] hover:text-white"
                      aria-label={isCurrent && isPlaying ? 'Tạm dừng' : `Phát ${song.title}`}
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="h-4 w-4 fill-[#1DB954] text-[#1DB954]" />
                      ) : (
                        <>
                          <span className="group-hover:hidden tabular-nums">{idx + 1}</span>
                          <Play className="hidden h-4 w-4 fill-white text-white group-hover:block" />
                        </>
                      )}
                    </button>
                  </div>

                  <div
                    onClick={() =>
                      isCurrent ? togglePlay() : playSong(song.id, queueOrder)
                    }
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                  >
                    <img
                      src={song.coverUrl}
                      alt={song.title}
                      className="h-10 w-10 shrink-0 rounded-md object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm font-semibold ${
                          isCurrent ? 'text-[#1DB954]' : 'text-white'
                        }`}
                      >
                        {song.title}
                      </p>
                      <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
                    </div>
                  </div>

                  <span className="hidden text-right text-xs tabular-nums text-[#B3B3B3] md:block">
                    {formatDuration(song.duration)}
                  </span>

                  <div className="flex shrink-0 items-center justify-end gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveTrack(idx, idx - 1)}
                      title="Đưa lên trên"
                      aria-label="Đưa lên trên"
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white disabled:opacity-25"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === plSongs.length - 1}
                      onClick={() => moveTrack(idx, idx + 1)}
                      title="Đưa xuống dưới"
                      aria-label="Đưa xuống dưới"
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white disabled:opacity-25"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleLikeSong(song.id)}
                      title={isLiked ? 'Bỏ yêu thích' : 'Yêu thích'}
                      className={`rounded-lg p-1.5 hover:bg-white/10 ${
                        isLiked ? 'text-rose-400' : 'text-[#B3B3B3] hover:text-white'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => addToQueue(song.id)}
                      title="Thêm vào hàng đợi"
                      className="hidden rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white sm:inline-flex"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareSong(song)}
                      title="Chia sẻ bài hát"
                      className="hidden rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-[#1DB954] sm:inline-flex"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeSongFromPlaylist(playlist.id, song.id)}
                      title="Xóa khỏi playlist"
                      aria-label="Xóa khỏi playlist"
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
