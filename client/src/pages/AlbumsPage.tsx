import { Plus, Play, Pencil, Trash2, Disc3 } from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import type { Album } from '../types/music';
import { formatTotalDuration } from '../utils/format';

interface AlbumsPageProps {
  onCreateAlbum: () => void;
  onEditAlbum: (album: Album) => void;
  onDeleteAlbum: (album: Album) => void;
}

export function AlbumsPage({
  onCreateAlbum,
  onEditAlbum,
  onDeleteAlbum,
}: AlbumsPageProps) {
  const { albums, songs, openAlbum, playAlbum } = useMusic();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Quản lý Album</h1>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            {albums.length} album · Xóa album sẽ không xóa file nhạc gốc.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateAlbum}
          className="inline-flex w-fit items-center gap-2 rounded-full bg-[#1DB954] px-5 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#1ed760]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Tạo album mới</span>
        </button>
      </div>

      {albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-16 text-center">
          <Disc3 className="mb-3 h-12 w-12 text-[#727272]" />
          <h2 className="text-lg font-bold text-white">Chưa có album nào</h2>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            Tạo album đầu tiên để sắp xếp thư viện nhạc của bạn.
          </p>
          <button
            type="button"
            onClick={onCreateAlbum}
            className="mt-4 rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
          >
            Tạo album ngay
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {albums.map((album) => {
            const albumSongs = songs.filter((s) => s.albumId === album.id);
            const totalDuration = albumSongs.reduce((sum, s) => sum + s.duration, 0);

            return (
              <div
                key={album.id}
                onClick={() => openAlbum(album.id)}
                className="group flex cursor-pointer flex-col rounded-2xl border border-white/5 bg-[#181818] p-4 transition-colors hover:bg-[#242424]"
              >
                <div className="relative mb-3.5 aspect-square overflow-hidden rounded-xl bg-[#242424] shadow-lg">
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
                    className="absolute right-3 bottom-3 flex h-12 w-12 translate-y-2 items-center justify-center rounded-full bg-[#1DB954] text-black opacity-0 shadow-xl transition-all group-hover:translate-y-0 group-hover:opacity-100 hover:bg-[#1ed760]"
                  >
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  </button>
                </div>

                <div className="flex-1">
                  <h2 className="truncate text-base font-bold text-white">{album.name}</h2>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#B3B3B3]">
                    {album.description || 'Chưa có mô tả cho album này.'}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="text-xs font-medium text-[#B3B3B3]">
                    {albumSongs.length} bài hát
                    {totalDuration > 0 ? ` · ${formatTotalDuration(totalDuration)}` : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditAlbum(album);
                      }}
                      title="Chỉnh sửa album"
                      aria-label="Chỉnh sửa album"
                      className="rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteAlbum(album);
                      }}
                      title="Xóa album"
                      aria-label="Xóa album"
                      className="rounded-lg p-1.5 text-[#B3B3B3] transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
