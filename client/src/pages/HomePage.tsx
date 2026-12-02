import { Play, Pause, Clock3, Disc3, Sparkles, Upload } from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useAuth } from '../contexts/AuthContext';
import { formatDateShort, formatDuration, getGreeting } from '../utils/format';

export function HomePage() {
  const { currentUser, isAdmin } = useAuth();
  const {
    songs,
    albums,
    currentSong,
    isPlaying,
    playSong,
    playAlbum,
    togglePlay,
    openAlbum,
    navigateTo,
    getAlbumById,
  } = useMusic();

  const accent = currentUser?.preferences.accentColor ?? '#1DB954';

  const recentlyPlayed = [...songs]
    .filter((s) => Boolean(s.lastPlayedAt))
    .sort((a, b) => (b.lastPlayedAt ?? '').localeCompare(a.lastPlayedAt ?? ''))
    .slice(0, 6);

  const recentlyAdded = [...songs]
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    .slice(0, 6);

  const quickPlaySongs = recentlyPlayed.length >= 4 ? recentlyPlayed.slice(0, 6) : songs.slice(0, 6);

  const handleQuickPlayAll = () => {
    if (songs.length === 0) return;
    playSong(
      songs[0].id,
      songs.map((s) => s.id)
    );
  };

  return (
    <div className="space-y-8">
      {/* Welcome Hero */}
      <section
        className="relative overflow-hidden rounded-2xl border border-white/10 p-5 sm:p-7"
        style={{
          background: `linear-gradient(135deg, ${accent}33 0%, #181818 58%, #121212 100%)`,
        }}
      >
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div
              className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-xs font-medium"
              style={{ color: accent }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{currentUser?.bio || 'Thư viện nhạc cá nhân'}</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {getGreeting()}, {currentUser?.displayName ?? 'bạn'}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-[#B3B3B3]">
              Kho nhạc chung hiện có{' '}
              <strong className="text-white">{songs.length} bài hát</strong> và{' '}
              <strong className="text-white">{albums.length} album</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleQuickPlayAll}
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-black shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98]"
              style={{ backgroundColor: accent }}
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Phát nhanh</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigateTo('upload')}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <Upload className="h-4 w-4" />
                <span>Tải nhạc lên</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Quick Play Grid */}
      <section>
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Phát nhanh</h2>
          <button
            type="button"
            onClick={() => navigateTo('songs')}
            className="text-xs font-semibold text-[#B3B3B3] hover:text-white"
          >
            Xem tất cả bài hát
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quickPlaySongs.map((song) => {
            const isCurrent = currentSong?.id === song.id;
            return (
              <div
                key={song.id}
                onClick={() => (isCurrent ? togglePlay() : playSong(song.id))}
                className={`group flex cursor-pointer items-center gap-3 overflow-hidden rounded-xl border transition-colors ${
                  isCurrent
                    ? 'border-[#1DB954]/40 bg-[#242424]'
                    : 'border-white/5 bg-[#181818] hover:bg-[#242424]'
                }`}
              >
                <img
                  src={song.coverUrl}
                  alt={song.title}
                  className="h-16 w-16 shrink-0 object-cover"
                />
                <div className="min-w-0 flex-1 py-2">
                  <p
                    className={`truncate text-sm font-semibold ${
                      isCurrent ? 'text-[#1DB954]' : 'text-white'
                    }`}
                  >
                    {song.title}
                  </p>
                  <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isCurrent) togglePlay();
                    else playSong(song.id);
                  }}
                  aria-label={isCurrent && isPlaying ? 'Tạm dừng' : `Phát ${song.title}`}
                  className={`mr-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1DB954] text-black shadow-lg transition-all ${
                    isCurrent && isPlaying
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 sm:translate-y-0.5 sm:group-hover:translate-y-0'
                  }`}
                >
                  {isCurrent && isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Featured Albums */}
      <section>
        <div className="mb-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Disc3 className="h-5 w-5 text-[#1DB954]" />
            <h2 className="text-lg font-bold text-white">Album nổi bật</h2>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('albums')}
            className="text-xs font-semibold text-[#B3B3B3] hover:text-white"
          >
            Xem tất cả ({albums.length})
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {albums.slice(0, 6).map((album) => {
            const songCount = songs.filter((s) => s.albumId === album.id).length;
            return (
              <div
                key={album.id}
                onClick={() => openAlbum(album.id)}
                className="group cursor-pointer rounded-xl bg-[#181818] p-3.5 transition-colors hover:bg-[#242424]"
              >
                <div className="relative mb-3 aspect-square overflow-hidden rounded-lg bg-[#242424] shadow-lg">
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
                    className="absolute right-2.5 bottom-2.5 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-[#1DB954] text-black opacity-0 shadow-xl transition-all group-hover:translate-y-0 group-hover:opacity-100 hover:bg-[#1ed760]"
                  >
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  </button>
                </div>
                <p className="truncate text-sm font-bold text-white">{album.name}</p>
                <p className="mt-0.5 truncate text-xs text-[#B3B3B3]">{songCount} bài hát</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recently Played & Recently Added */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recently Played */}
        <section className="rounded-2xl border border-white/5 bg-[#181818] p-4 sm:p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Nghe gần đây</h2>
            <span className="text-xs text-[#B3B3B3]">{recentlyPlayed.length} bài hát</span>
          </div>
          <div className="space-y-1">
            {recentlyPlayed.map((song) => {
              const isCurrent = currentSong?.id === song.id;
              const album = getAlbumById(song.albumId);
              return (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => (isCurrent ? togglePlay() : playSong(song.id))}
                  className="group flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-[#242424]"
                >
                  <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-md">
                    <img
                      src={song.coverUrl}
                      alt={song.title}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
                      {isCurrent && isPlaying ? (
                        <Pause className="h-4 w-4 fill-white text-white" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-white text-white" />
                      )}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-sm font-semibold ${
                        isCurrent ? 'text-[#1DB954]' : 'text-white'
                      }`}
                    >
                      {song.title}
                    </p>
                    <p className="truncate text-xs text-[#B3B3B3]">
                      {song.artist} · {album?.name ?? 'Chưa có album'}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-[#B3B3B3]">
                    {formatDuration(song.duration)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recently Added */}
        <section className="rounded-2xl border border-white/5 bg-[#181818] p-4 sm:p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Thêm gần đây</h2>
            <span className="inline-flex items-center gap-1 text-xs text-[#B3B3B3]">
              <Clock3 className="h-3.5 w-3.5" /> Mới nhất
            </span>
          </div>
          <div className="space-y-1">
            {recentlyAdded.map((song) => {
              const isCurrent = currentSong?.id === song.id;
              return (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => (isCurrent ? togglePlay() : playSong(song.id))}
                  className="group flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-[#242424]"
                >
                  <img
                    src={song.coverUrl}
                    alt={song.title}
                    className="h-11 w-11 shrink-0 rounded-md object-cover"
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
                  <div className="shrink-0 text-right">
                    <span className="block text-xs tabular-nums text-[#B3B3B3]">
                      {formatDuration(song.duration)}
                    </span>
                    <span className="block text-[11px] text-[#727272]">
                      {formatDateShort(song.addedAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
