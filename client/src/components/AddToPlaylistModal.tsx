import { Check, ListMusic, Plus } from 'lucide-react';
import { Modal } from './Modal';
import { useMusic } from '../hooks/useMusic';
import type { Song } from '../types/music';

interface AddToPlaylistModalProps {
  song: Song | null;
  onClose: () => void;
  onCreatePlaylistFromSong: (song: Song) => void;
}

export function AddToPlaylistModal({
  song,
  onClose,
  onCreatePlaylistFromSong,
}: AddToPlaylistModalProps) {
  const { playlists, addSongToPlaylist } = useMusic();

  if (!song) return null;

  return (
    <Modal isOpen={Boolean(song)} onClose={onClose} title="Thêm vào Playlist">
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#121212] p-3">
          <img
            src={song.coverUrl}
            alt={song.title}
            className="h-11 w-11 shrink-0 rounded-md object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-white">{song.title}</p>
            <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onCreatePlaylistFromSong(song);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#1DB954]/50 bg-[#1DB954]/10 py-2.5 text-sm font-bold text-[#1DB954] transition-colors hover:bg-[#1DB954]/20"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo Playlist mới với bài hát này</span>
        </button>

        {playlists.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#121212] py-8 text-center">
            <ListMusic className="mx-auto mb-2 h-8 w-8 text-[#727272]" />
            <p className="text-sm font-semibold text-white">Bạn chưa có playlist nào</p>
            <p className="mt-1 text-xs text-[#B3B3B3]">
              Nhấn nút phía trên để tạo playlist đầu tiên của bạn.
            </p>
          </div>
        ) : (
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {playlists.map((pl) => {
              const alreadyAdded = pl.songIds.includes(song.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={async () => {
                    const ok = await addSongToPlaylist(pl.id, song.id);
                    if (ok) onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                    alreadyAdded
                      ? 'cursor-default border-white/5 bg-white/[0.03] opacity-65'
                      : 'border-white/10 bg-[#121212] hover:border-[#1DB954]/50 hover:bg-[#1d1d1d]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={pl.coverUrl}
                      alt={pl.name}
                      className="h-10 w-10 shrink-0 rounded-md object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{pl.name}</p>
                      <p className="text-xs text-[#B3B3B3]">{pl.songCount} bài hát</p>
                    </div>
                  </div>
                  {alreadyAdded ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1DB954]/15 px-2.5 py-1 text-[11px] font-semibold text-[#1DB954]">
                      <Check className="h-3.5 w-3.5" /> Đã có
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white">
                      Thêm
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
