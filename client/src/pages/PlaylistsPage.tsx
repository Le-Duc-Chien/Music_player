import { useMemo, useState } from 'react';
import { ListMusic, Pencil, Play, Plus, Search, Share2, Trash2 } from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import type { Playlist } from '../types/music';
import { formatDateShort } from '../utils/format';

interface PlaylistsPageProps {
  onCreatePlaylist: () => void;
  onEditPlaylist: (playlist: Playlist) => void;
  onDeletePlaylist: (playlist: Playlist) => void;
  onSharePlaylist: (playlist: Playlist) => void;
}

export function PlaylistsPage({
  onCreatePlaylist,
  onEditPlaylist,
  onDeletePlaylist,
  onSharePlaylist,
}: PlaylistsPageProps) {
  const { playlists, openPlaylist, playPlaylist, isLibraryLoading } = useMusic();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
    );
  }, [playlists, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Playlist của bạn</h1>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            {playlists.length} playlist cá nhân · Lưu trữ bền vững trên PostgreSQL
          </p>
        </div>

        <button
          type="button"
          onClick={onCreatePlaylist}
          className="inline-flex w-fit items-center gap-2 rounded-full bg-[#1DB954] px-5 py-2.5 text-sm font-bold text-black shadow-lg transition-transform hover:scale-[1.02] hover:bg-[#1ed760]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Tạo Playlist mới</span>
        </button>
      </div>

      {/* Search */}
      {playlists.length > 0 && (
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#B3B3B3]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm trong danh sách playlist..."
            className="w-full rounded-full border border-white/10 bg-[#181818] py-2 pr-4 pl-10 text-sm text-white placeholder-[#727272] outline-none focus:border-[#1DB954]"
          />
        </div>
      )}

      {isLibraryLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl bg-[#181818]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-16 text-center">
          <ListMusic className="mb-3 h-11 w-11 text-[#727272]" />
          <h2 className="text-base font-bold text-white">
            {playlists.length === 0 ? 'Chưa có playlist nào' : 'Không tìm thấy playlist phù hợp'}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-[#B3B3B3]">
            Tạo playlist để gom các bài hát yêu thích theo tâm trạng, công việc hoặc chia sẻ với bạn
            bè.
          </p>
          {playlists.length === 0 && (
            <button
              type="button"
              onClick={onCreatePlaylist}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
            >
              <Plus className="h-4 w-4" />
              <span>Tạo Playlist đầu tiên</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((pl) => (
            <div
              key={pl.id}
              onClick={() => openPlaylist(pl.id)}
              className="group cursor-pointer rounded-xl border border-white/5 bg-[#181818] p-3.5 transition-colors hover:bg-[#242424]"
            >
              <div className="relative mb-3 aspect-square overflow-hidden rounded-lg bg-[#242424] shadow-lg">
                <img
                  src={pl.coverUrl}
                  alt={pl.name}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    playPlaylist(pl.id, false);
                  }}
                  aria-label={`Phát playlist ${pl.name}`}
                  className="absolute right-2.5 bottom-2.5 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-[#1DB954] text-black opacity-0 shadow-xl transition-all group-hover:translate-y-0 group-hover:opacity-100 hover:bg-[#1ed760]"
                >
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                </button>
              </div>

              <p className="truncate text-sm font-bold text-white">{pl.name}</p>
              <p className="mt-0.5 truncate text-xs text-[#B3B3B3]">
                {pl.songCount} bài hát · {formatDateShort(pl.updatedAt)}
              </p>

              <div className="mt-3 flex items-center justify-end gap-1 border-t border-white/5 pt-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSharePlaylist(pl);
                  }}
                  title="Chia sẻ playlist"
                  className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-[#1DB954]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditPlaylist(pl);
                  }}
                  title="Sửa playlist"
                  className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeletePlaylist(pl);
                  }}
                  title="Xóa playlist"
                  className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-rose-500/15 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
