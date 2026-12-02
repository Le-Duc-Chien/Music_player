import { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Pencil,
  Trash2,
  ListPlus,
  ListStart,
  Search,
  ArrowUpDown,
  Clock3,
  Music,
  Heart,
  FolderPlus,
  Share2,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useAuth } from '../contexts/AuthContext';
import type { Song, SongSortField, SortDirection } from '../types/music';
import { formatDateShort, formatDuration, formatTotalDuration } from '../utils/format';

interface SongsPageProps {
  onEditSong: (song: Song) => void;
  onDeleteSong: (song: Song) => void;
  onAddToPlaylist: (song: Song) => void;
  onShareSong: (song: Song) => void;
}

export function SongsPage({
  onEditSong,
  onDeleteSong,
  onAddToPlaylist,
  onShareSong,
}: SongsPageProps) {
  const { currentUser } = useAuth();
  const {
    songs,
    albums,
    likedSongIds,
    toggleLikeSong,
    currentSong,
    isPlaying,
    playSong,
    togglePlay,
    playNext,
    addToQueue,
    openAlbum,
    getAlbumById,
    globalSearchQuery,
  } = useMusic();

  const compactMode = currentUser?.preferences.compactMode ?? false;

  const [localSearch, setLocalSearch] = useState('');
  const [albumFilter, setAlbumFilter] = useState<string>('ALL');
  const [sortField, setSortField] = useState<SongSortField>('addedAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const effectiveSearch = (localSearch || globalSearchQuery).trim().toLowerCase();

  const filteredSongs = useMemo(() => {
    const filtered = songs.filter((song) => {
      if (albumFilter === 'UNASSIGNED' && song.albumId !== null) return false;
      if (albumFilter !== 'ALL' && albumFilter !== 'UNASSIGNED' && song.albumId !== albumFilter) {
        return false;
      }
      if (!effectiveSearch) return true;
      const alb = getAlbumById(song.albumId);
      return (
        song.title.toLowerCase().includes(effectiveSearch) ||
        song.artist.toLowerCase().includes(effectiveSearch) ||
        (alb?.name.toLowerCase().includes(effectiveSearch) ?? false)
      );
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortField === 'artist') cmp = a.artist.localeCompare(b.artist);
      else if (sortField === 'duration') cmp = a.duration - b.duration;
      else if (sortField === 'addedAt') cmp = a.addedAt.localeCompare(b.addedAt);
      else if (sortField === 'album') {
        const albA = getAlbumById(a.albumId)?.name ?? 'zzz';
        const albB = getAlbumById(b.albumId)?.name ?? 'zzz';
        cmp = albA.localeCompare(albB);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [albumFilter, effectiveSearch, getAlbumById, songs, sortDir, sortField]);

  const totalSeconds = filteredSongs.reduce((acc, s) => acc + s.duration, 0);

  const toggleSort = (field: SongSortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'addedAt' ? 'desc' : 'asc');
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Tất cả bài hát</h1>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            {filteredSongs.length} bài hát · {formatTotalDuration(totalSeconds)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (filteredSongs.length > 0) {
              playSong(
                filteredSongs[0].id,
                filteredSongs.map((s) => s.id)
              );
            }
          }}
          disabled={filteredSongs.length === 0}
          className="inline-flex w-fit items-center gap-2 rounded-full bg-[#1DB954] px-5 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#1ed760] disabled:opacity-40"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Phát danh sách</span>
        </button>
      </div>

      {/* Filters & Sort Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-[#181818] p-3.5 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#B3B3B3]" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Lọc theo tên bài hát hoặc nghệ sĩ..."
            className="w-full rounded-lg border border-white/10 bg-[#242424] py-2 pr-3 pl-9 text-sm text-white placeholder-[#727272] outline-none focus:border-[#1DB954]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={albumFilter}
            onChange={(e) => setAlbumFilter(e.target.value)}
            aria-label="Lọc theo album"
            className="rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white outline-none focus:border-[#1DB954]"
          >
            <option value="ALL">Tất cả album</option>
            <option value="UNASSIGNED">Chưa có album</option>
            {albums.map((alb) => (
              <option key={alb.id} value={alb.id}>
                {alb.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <select
              value={sortField}
              onChange={(e) => setSortField(e.target.value as SongSortField)}
              aria-label="Sắp xếp theo"
              className="rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white outline-none focus:border-[#1DB954]"
            >
              <option value="addedAt">Ngày thêm</option>
              <option value="title">Tên bài hát</option>
              <option value="artist">Nghệ sĩ</option>
              <option value="album">Album</option>
              <option value="duration">Thời lượng</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              title={sortDir === 'asc' ? 'Tăng dần' : 'Giảm dần'}
              className="flex h-[38px] items-center gap-1 rounded-lg border border-white/10 bg-[#242424] px-3 text-xs font-semibold text-[#B3B3B3] hover:text-white"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>{sortDir === 'asc' ? 'A→Z' : 'Z→A'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredSongs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-16 text-center">
          <Music className="mb-3 h-10 w-10 text-[#727272]" />
          <p className="text-base font-bold text-white">Không có bài hát nào</p>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            Hãy thử thay đổi bộ lọc hoặc tải thêm nhạc vào thư viện.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-[#181818]">
          {/* Desktop Table Header */}
          <div className="hidden grid-cols-[44px_minmax(0,2.2fr)_minmax(0,1.2fr)_110px_80px_140px] items-center gap-3 border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase md:grid">
            <span className="text-center">#</span>
            <button
              type="button"
              onClick={() => toggleSort('title')}
              className="text-left hover:text-white"
            >
              Bài hát
            </button>
            <button
              type="button"
              onClick={() => toggleSort('album')}
              className="text-left hover:text-white"
            >
              Album
            </button>
            <button
              type="button"
              onClick={() => toggleSort('addedAt')}
              className="text-left hover:text-white"
            >
              Ngày thêm
            </button>
            <button
              type="button"
              onClick={() => toggleSort('duration')}
              className="flex items-center justify-end gap-1 hover:text-white"
            >
              <Clock3 className="h-3.5 w-3.5" />
            </button>
            <span className="text-right">Thao tác</span>
          </div>

          {/* Song Rows */}
          <div className="divide-y divide-white/5">
            {filteredSongs.map((song, index) => {
              const isCurrent = currentSong?.id === song.id;
              const isLiked = likedSongIds.includes(song.id);
              const album = getAlbumById(song.albumId);
              const queueOrder = filteredSongs.map((s) => s.id);

              return (
                <div
                  key={song.id}
                  className={`group flex items-center gap-3 px-3 transition-colors hover:bg-[#242424] md:grid md:grid-cols-[44px_minmax(0,2.2fr)_minmax(0,1.2fr)_110px_80px_140px] md:px-4 ${
                    compactMode ? 'py-1.5' : 'py-2.5'
                  } ${isCurrent ? 'bg-white/[0.04]' : ''}`}
                >
                  {/* Index / Play button (Desktop) */}
                  <div className="hidden items-center justify-center md:flex">
                    <button
                      type="button"
                      onClick={() =>
                        isCurrent ? togglePlay() : playSong(song.id, queueOrder)
                      }
                      aria-label={isCurrent && isPlaying ? 'Tạm dừng' : `Phát ${song.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-sm text-[#B3B3B3] hover:text-white"
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="h-4 w-4 fill-[#1DB954] text-[#1DB954]" />
                      ) : (
                        <>
                          <span className="group-hover:hidden tabular-nums">{index + 1}</span>
                          <Play className="hidden h-4 w-4 fill-white text-white group-hover:block" />
                        </>
                      )}
                    </button>
                  </div>

                  {/* Artwork + Title + Artist */}
                  <div
                    onClick={() =>
                      isCurrent ? togglePlay() : playSong(song.id, queueOrder)
                    }
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                  >
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-md">
                      <img
                        src={song.coverUrl}
                        alt={song.title}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100 md:hidden">
                        {isCurrent && isPlaying ? (
                          <Pause className="h-4 w-4 fill-white text-white" />
                        ) : (
                          <Play className="ml-0.5 h-4 w-4 fill-white text-white" />
                        )}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p
                          className={`truncate text-sm font-semibold ${
                            isCurrent ? 'text-[#1DB954]' : 'text-white'
                          }`}
                        >
                          {song.title}
                        </p>
                        <span className="hidden shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[#B3B3B3] sm:inline">
                          {song.format}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[#B3B3B3]">
                        {song.artist}
                        <span className="md:hidden">
                          {' '}
                          · {album ? album.name : 'Chưa có album'}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Album Column (Desktop) */}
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
                      <span className="inline-block rounded-full border border-white/10 px-2 py-0.5 text-xs text-[#727272]">
                        Chưa có album
                      </span>
                    )}
                  </div>

                  {/* Date Added (Desktop) */}
                  <span className="hidden text-xs text-[#B3B3B3] md:block">
                    {formatDateShort(song.addedAt)}
                  </span>

                  {/* Duration */}
                  <span className="hidden text-right text-xs tabular-nums text-[#B3B3B3] md:block">
                    {formatDuration(song.duration)}
                  </span>

                  {/* Row Actions */}
                  <div className="flex shrink-0 items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => void toggleLikeSong(song.id)}
                      title={isLiked ? 'Bỏ yêu thích' : 'Yêu thích'}
                      aria-label={isLiked ? 'Bỏ yêu thích' : 'Yêu thích'}
                      className={`rounded-lg p-1.5 transition-colors hover:bg-white/10 ${
                        isLiked ? 'text-rose-400' : 'text-[#B3B3B3] hover:text-white'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToPlaylist(song)}
                      title="Thêm vào Playlist"
                      aria-label="Thêm vào Playlist"
                      className="rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <FolderPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareSong(song)}
                      title="Chia sẻ bài hát"
                      aria-label="Chia sẻ bài hát"
                      className="hidden rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-[#1DB954] sm:inline-flex"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => playNext(song.id)}
                      title="Phát tiếp theo"
                      aria-label="Phát tiếp theo"
                      className="hidden rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
                    >
                      <ListStart className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => addToQueue(song.id)}
                      title="Thêm vào hàng đợi"
                      aria-label="Thêm vào hàng đợi"
                      className="hidden rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditSong(song)}
                      title="Chỉnh sửa bài hát"
                      aria-label="Chỉnh sửa bài hát"
                      className="rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSong(song)}
                      title="Xóa bài hát"
                      aria-label="Xóa bài hát"
                      className="rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-rose-500/15 hover:text-rose-400"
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
