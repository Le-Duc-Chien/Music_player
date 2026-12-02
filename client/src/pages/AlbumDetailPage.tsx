import {
  ArrowLeft,
  Play,
  Pause,
  Shuffle,
  Pencil,
  Trash2,
  Clock3,
  Music,
  Upload,
  ListPlus,
  Heart,
  FolderPlus,
  Share2,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useAuth } from '../contexts/AuthContext';
import type { Album, Song } from '../types/music';
import { formatDateShort, formatDuration, formatTotalDuration } from '../utils/format';

interface AlbumDetailPageProps {
  onEditAlbum: (album: Album) => void;
  onDeleteAlbum: (album: Album) => void;
  onEditSong: (song: Song) => void;
  onDeleteSong: (song: Song) => void;
  onAddToPlaylist: (song: Song) => void;
  onShareSong: (song: Song) => void;
}

export function AlbumDetailPage({
  onEditAlbum,
  onDeleteAlbum,
  onEditSong,
  onDeleteSong,
  onAddToPlaylist,
  onShareSong,
}: AlbumDetailPageProps) {
  const { isAdmin } = useAuth();
  const {
    selectedAlbumId,
    getAlbumById,
    getSongsByAlbum,
    navigateTo,
    currentSong,
    isPlaying,
    likedSongIds,
    toggleLikeSong,
    playSong,
    playAlbum,
    togglePlay,
    addToQueue,
  } = useMusic();

  const album = getAlbumById(selectedAlbumId);

  if (!album) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-20 text-center">
        <p className="text-lg font-bold text-white">Không tìm thấy album</p>
        <button
          type="button"
          onClick={() => navigateTo('albums')}
          className="mt-4 rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
        >
          Quay lại danh sách album
        </button>
      </div>
    );
  }

  const albumSongs = getSongsByAlbum(album.id);
  const totalSeconds = albumSongs.reduce((acc, s) => acc + s.duration, 0);
  const queueOrder = albumSongs.map((s) => s.id);

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigateTo('albums')}
        className="inline-flex items-center gap-2 rounded-full bg-[#181818] px-3.5 py-1.5 text-xs font-semibold text-[#B3B3B3] transition-colors hover:bg-[#242424] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Tất cả album</span>
      </button>

      {/* Album Hero */}
      <section
        className="overflow-hidden rounded-2xl border border-white/10 p-5 sm:p-7"
        style={{
          background: `linear-gradient(135deg, ${album.accentColor}44 0%, #181818 65%, #121212 100%)`,
        }}
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
          <div className="h-44 w-44 shrink-0 overflow-hidden rounded-xl bg-[#242424] shadow-2xl sm:h-52 sm:w-52">
            <img
              src={album.coverUrl}
              alt={album.name}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1">
            <span className="text-xs font-bold tracking-widest text-[#B3B3B3] uppercase">
              Album
            </span>
            <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {album.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#B3B3B3]">
              {album.description || 'Chưa có mô tả cho album này.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-medium text-[#B3B3B3]">
              <span className="text-white font-semibold">{albumSongs.length} bài hát</span>
              <span>•</span>
              <span>{formatTotalDuration(totalSeconds)}</span>
              <span>•</span>
              <span>Cập nhật {formatDateShort(album.updatedAt)}</span>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => playAlbum(album.id, false)}
            disabled={albumSongs.length === 0}
            className="inline-flex items-center gap-2 rounded-full bg-[#1DB954] px-6 py-2.5 text-sm font-bold text-black shadow-lg transition-transform hover:scale-[1.02] hover:bg-[#1ed760] disabled:opacity-40"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Phát album</span>
          </button>

          <button
            type="button"
            onClick={() => playAlbum(album.id, true)}
            disabled={albumSongs.length === 0}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-40"
          >
            <Shuffle className="h-4 w-4" />
            <span>Phát ngẫu nhiên</span>
          </button>

          <button
            type="button"
            onClick={() => onEditAlbum(album)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
          >
            <Pencil className="h-4 w-4" />
            <span>Sửa album</span>
          </button>

          <button
            type="button"
            onClick={() => onDeleteAlbum(album)}
            className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
          >
            <Trash2 className="h-4 w-4" />
            <span>Xóa album</span>
          </button>
        </div>
      </section>

      {/* Song List */}
      {albumSongs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-14 text-center">
          <Music className="mb-3 h-10 w-10 text-[#727272]" />
          <h2 className="text-base font-bold text-white">Album này chưa có bài hát</h2>
          <p className="mt-1 max-w-sm text-sm text-[#B3B3B3]">
            {isAdmin
              ? 'Bạn có thể tải nhạc mới vào album này hoặc chuyển bài hát từ mục Bài hát.'
              : 'Album này hiện chưa có bài hát nào.'}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigateTo('upload')}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
            >
              <Upload className="h-4 w-4" />
              <span>Tải nhạc lên</span>
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-[#181818]">
          <div className="hidden grid-cols-[44px_minmax(0,2fr)_110px_80px_112px] items-center gap-3 border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase md:grid">
            <span className="text-center">#</span>
            <span>Bài hát</span>
            <span>Ngày thêm</span>
            <span className="flex justify-end">
              <Clock3 className="h-3.5 w-3.5" />
            </span>
            <span className="text-right">Thao tác</span>
          </div>

          <div className="divide-y divide-white/5">
            {albumSongs.map((song, idx) => {
              const isCurrent = currentSong?.id === song.id;
              return (
                <div
                  key={song.id}
                  className={`group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[#242424] md:grid md:grid-cols-[44px_minmax(0,2fr)_110px_80px_112px] md:px-4 ${
                    isCurrent ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <div className="hidden items-center justify-center md:flex">
                    <button
                      type="button"
                      onClick={() =>
                        isCurrent ? togglePlay() : playSong(song.id, queueOrder)
                      }
                      className="flex h-8 w-8 items-center justify-center text-sm text-[#B3B3B3] hover:text-white"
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
                      <div className="flex items-center gap-2">
                        <p
                          className={`truncate text-sm font-semibold ${
                            isCurrent ? 'text-[#1DB954]' : 'text-white'
                          }`}
                        >
                          {song.title}
                        </p>
                        <span className="hidden rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[#B3B3B3] sm:inline">
                          {song.format}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
                    </div>
                  </div>

                  <span className="hidden text-xs text-[#B3B3B3] md:block">
                    {formatDateShort(song.addedAt)}
                  </span>

                  <span className="hidden text-right text-xs tabular-nums text-[#B3B3B3] md:block">
                    {formatDuration(song.duration)}
                  </span>

                  <div className="flex shrink-0 items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => void toggleLikeSong(song.id)}
                      title={likedSongIds.includes(song.id) ? 'Bỏ yêu thích' : 'Yêu thích'}
                      className={`rounded-lg p-1.5 hover:bg-white/10 ${
                        likedSongIds.includes(song.id)
                          ? 'text-rose-400'
                          : 'text-[#B3B3B3] hover:text-white'
                      }`}
                    >
                      <Heart
                        className={`h-4 w-4 ${likedSongIds.includes(song.id) ? 'fill-current' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToPlaylist(song)}
                      title="Thêm vào Playlist"
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
                    >
                      <FolderPlus className="h-4 w-4" />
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
                      onClick={() => addToQueue(song.id)}
                      title="Thêm vào hàng đợi"
                      className="hidden rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white sm:inline-flex"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditSong(song)}
                      title="Chỉnh sửa / Chuyển album"
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSong(song)}
                      title="Xóa bài hát"
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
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
