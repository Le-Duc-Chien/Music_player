import {
  Clock3,
  FolderPlus,
  Heart,
  ListPlus,
  Pause,
  Play,
  Share2,
  Shuffle,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import type { Song } from '../types/music';
import { formatDateShort, formatDuration, formatTotalDuration } from '../utils/format';

interface FavoritesPageProps {
  onAddToPlaylist: (song: Song) => void;
  onShareSong: (song: Song) => void;
}

export function FavoritesPage({ onAddToPlaylist, onShareSong }: FavoritesPageProps) {
  const {
    favoriteSongs,
    favoriteEntries,
    currentSong,
    isPlaying,
    playSong,
    togglePlay,
    toggleLikeSong,
    addToQueue,
    getAlbumById,
    openAlbum,
    navigateTo,
  } = useMusic();

  const totalSeconds = favoriteSongs.reduce((acc, s) => acc + s.duration, 0);
  const queueOrder = favoriteSongs.map((s) => s.id);
  const favDateMap = new Map(favoriteEntries.map((f) => [f.songId, f.favoritedAt]));

  const handlePlayAll = (shuffle = false) => {
    if (favoriteSongs.length === 0) return;
    const ids = [...queueOrder];
    if (shuffle) {
      for (let i = ids.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
    }
    playSong(ids[0], ids);
  };

  return (
    <div className="space-y-6">
      {/* Spotify-style Liked Songs Hero */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-rose-600/40 via-[#181818] to-[#121212] p-5 sm:p-7">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
          <div className="flex h-40 w-40 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-fuchsia-600 shadow-2xl sm:h-48 sm:w-48">
            <Heart className="h-20 w-20 fill-white text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-xs font-bold tracking-widest text-[#B3B3B3] uppercase">
              Bộ sưu tập cá nhân
            </span>
            <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Bài hát yêu thích
            </h1>
            <p className="mt-2 text-sm text-[#B3B3B3]">
              Danh sách bài hát bạn đã thả tim · Sắp xếp theo thời gian thêm gần nhất.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-medium text-[#B3B3B3]">
              <span className="font-semibold text-white">{favoriteSongs.length} bài hát</span>
              <span>•</span>
              <span>{formatTotalDuration(totalSeconds)}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => handlePlayAll(false)}
            disabled={favoriteSongs.length === 0}
            className="inline-flex items-center gap-2 rounded-full bg-[#1DB954] px-6 py-2.5 text-sm font-bold text-black shadow-lg transition-transform hover:scale-[1.02] hover:bg-[#1ed760] disabled:opacity-40"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Phát tất cả</span>
          </button>
          <button
            type="button"
            onClick={() => handlePlayAll(true)}
            disabled={favoriteSongs.length === 0}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-40"
          >
            <Shuffle className="h-4 w-4" />
            <span>Phát ngẫu nhiên</span>
          </button>
        </div>
      </section>

      {favoriteSongs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-16 text-center">
          <Heart className="mb-3 h-10 w-10 text-[#727272]" />
          <h2 className="text-base font-bold text-white">Chưa có bài hát yêu thích nào</h2>
          <p className="mt-1 max-w-sm text-sm text-[#B3B3B3]">
            Nhấn biểu tượng trái tim trên bất kỳ bài hát nào để lưu vào đây.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('songs')}
            className="mt-4 rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
          >
            Xem kho nhạc
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-[#181818]">
          <div className="hidden grid-cols-[44px_minmax(0,2fr)_minmax(0,1fr)_110px_80px_140px] items-center gap-3 border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase md:grid">
            <span className="text-center">#</span>
            <span>Bài hát</span>
            <span>Album</span>
            <span>Đã thích</span>
            <span className="flex justify-end">
              <Clock3 className="h-3.5 w-3.5" />
            </span>
            <span className="text-right">Thao tác</span>
          </div>

          <div className="divide-y divide-white/5">
            {favoriteSongs.map((song, idx) => {
              const isCurrent = currentSong?.id === song.id;
              const album = getAlbumById(song.albumId);
              const likedAt = favDateMap.get(song.id) ?? song.addedAt;
              return (
                <div
                  key={song.id}
                  className={`group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[#242424] md:grid md:grid-cols-[44px_minmax(0,2fr)_minmax(0,1fr)_110px_80px_140px] md:px-4 ${
                    isCurrent ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <div className="hidden items-center justify-center md:flex">
                    <button
                      type="button"
                      onClick={() => (isCurrent ? togglePlay() : playSong(song.id, queueOrder))}
                      className="flex h-8 w-8 items-center justify-center text-sm text-[#B3B3B3] hover:text-white"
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
                    onClick={() => (isCurrent ? togglePlay() : playSong(song.id, queueOrder))}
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

                  <div className="hidden min-w-0 md:block">
                    {album ? (
                      <button
                        type="button"
                        onClick={() => openAlbum(album.id)}
                        className="max-w-full truncate text-sm text-[#B3B3B3] hover:text-white hover:underline"
                      >
                        {album.name}
                      </button>
                    ) : (
                      <span className="text-xs text-[#727272]">—</span>
                    )}
                  </div>

                  <span className="hidden text-xs text-[#B3B3B3] md:block">
                    {formatDateShort(likedAt)}
                  </span>

                  <span className="hidden text-right text-xs tabular-nums text-[#B3B3B3] md:block">
                    {formatDuration(song.duration)}
                  </span>

                  <div className="flex shrink-0 items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => void toggleLikeSong(song.id)}
                      title="Bỏ yêu thích"
                      className="rounded-lg p-1.5 text-rose-400 hover:bg-white/10"
                    >
                      <Heart className="h-4 w-4 fill-current" />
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
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-[#1DB954]"
                    >
                      <Share2 className="h-4 w-4" />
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
