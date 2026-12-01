import { useMemo, useState } from 'react';
import { Search, Play, Pause, Disc3, Music } from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import type { AudioFormat } from '../types/music';
import { formatDuration } from '../utils/format';

export function SearchPage() {
  const {
    songs,
    albums,
    globalSearchQuery,
    setGlobalSearchQuery,
    currentSong,
    isPlaying,
    playSong,
    togglePlay,
    openAlbum,
    playAlbum,
    getAlbumById,
  } = useMusic();

  const [formatFilter, setFormatFilter] = useState<'ALL' | AudioFormat>('ALL');

  const query = globalSearchQuery.trim().toLowerCase();

  const matchedAlbums = useMemo(() => {
    if (!query) return albums;
    return albums.filter(
      (a) =>
        a.name.toLowerCase().includes(query) || a.description.toLowerCase().includes(query)
    );
  }, [albums, query]);

  const matchedSongs = useMemo(() => {
    return songs.filter((s) => {
      if (formatFilter !== 'ALL' && s.format !== formatFilter) return false;
      if (!query) return true;
      const alb = getAlbumById(s.albumId);
      return (
        s.title.toLowerCase().includes(query) ||
        s.artist.toLowerCase().includes(query) ||
        (alb?.name.toLowerCase().includes(query) ?? false)
      );
    });
  }, [formatFilter, getAlbumById, query, songs]);

  const formats: ('ALL' | AudioFormat)[] = ['ALL', 'FLAC', 'MP3', 'WAV', 'M4A'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Tìm kiếm</h1>
          <p className="text-sm text-[#B3B3B3]">
            Tìm nhanh theo tên bài hát, nghệ sĩ, album hoặc định dạng âm thanh.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {formats.map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormatFilter(fmt)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                formatFilter === fmt
                  ? 'bg-[#1DB954] text-black'
                  : 'bg-[#181818] text-[#B3B3B3] hover:bg-[#242424] hover:text-white'
              }`}
            >
              {fmt === 'ALL' ? 'Tất cả định dạng' : fmt}
            </button>
          ))}
        </div>
      </div>

      {matchedSongs.length === 0 && matchedAlbums.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] px-6 py-16 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#242424] text-[#B3B3B3]">
            <Search className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-white">Không tìm thấy kết quả phù hợp</h2>
          <p className="mt-1 max-w-md text-sm text-[#B3B3B3]">
            Không có bài hát hoặc album nào khớp với từ khóa &ldquo;{globalSearchQuery}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setGlobalSearchQuery('');
              setFormatFilter('ALL');
            }}
            className="mt-4 rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-white/90"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : (
        <>
          {/* Matching Songs */}
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Music className="h-4 w-4 text-[#1DB954]" />
              <h2 className="text-base font-bold text-white">
                Bài hát ({matchedSongs.length})
              </h2>
            </div>

            {matchedSongs.length === 0 ? (
              <p className="rounded-xl bg-[#181818] p-4 text-sm text-[#B3B3B3]">
                Không có bài hát nào phù hợp với bộ lọc hiện tại.
              </p>
            ) : (
              <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-[#181818]">
                {matchedSongs.slice(0, 12).map((song) => {
                  const isCurrent = currentSong?.id === song.id;
                  const album = getAlbumById(song.albumId);
                  return (
                    <div
                      key={song.id}
                      onClick={() => (isCurrent ? togglePlay() : playSong(song.id))}
                      className="group flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[#242424]"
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
                        <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
                      </div>

                      <span className="hidden truncate text-xs text-[#B3B3B3] md:inline md:max-w-[180px]">
                        {album?.name ?? 'Chưa có album'}
                      </span>

                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#B3B3B3]">
                        {song.format}
                      </span>

                      <span className="w-11 text-right text-xs tabular-nums text-[#B3B3B3]">
                        {formatDuration(song.duration)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Matching Albums */}
          {matchedAlbums.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-2">
                <Disc3 className="h-4 w-4 text-[#1DB954]" />
                <h2 className="text-base font-bold text-white">
                  Album ({matchedAlbums.length})
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {matchedAlbums.map((album) => {
                  const count = songs.filter((s) => s.albumId === album.id).length;
                  return (
                    <div
                      key={album.id}
                      onClick={() => openAlbum(album.id)}
                      className="group cursor-pointer rounded-xl bg-[#181818] p-3.5 transition-colors hover:bg-[#242424]"
                    >
                      <div className="relative mb-3 aspect-square overflow-hidden rounded-lg">
                        <img
                          src={album.coverUrl}
                          alt={album.name}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playAlbum(album.id);
                          }}
                          className="absolute right-2 bottom-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#1DB954] text-black opacity-0 shadow-lg transition-opacity group-hover:opacity-100"
                          aria-label={`Phát ${album.name}`}
                        >
                          <Play className="ml-0.5 h-4 w-4 fill-current" />
                        </button>
                      </div>
                      <p className="truncate text-sm font-bold text-white">{album.name}</p>
                      <p className="text-xs text-[#B3B3B3]">{count} bài hát</p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
