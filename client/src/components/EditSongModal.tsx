import React, { useEffect, useState } from 'react';
import type { Album, Song } from '../types/music';
import { Modal } from './Modal';

interface EditSongModalProps {
  isOpen: boolean;
  onClose: () => void;
  song: Song | null;
  albums: Album[];
  onSubmit: (songId: string, data: { title: string; artist: string; albumId: string | null }) => void;
}

export function EditSongModal({
  isOpen,
  onClose,
  song,
  albums,
  onSubmit,
}: EditSongModalProps) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [albumId, setAlbumId] = useState<string>('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !song) return;
    setTitle(song.title);
    setArtist(song.artist);
    setAlbumId(song.albumId ?? '');
    setError('');
  }, [isOpen, song]);

  if (!song) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Tên bài hát không được để trống.');
      return;
    }
    onSubmit(song.id, {
      title: title.trim(),
      artist: artist.trim() || 'Unknown Artist',
      albumId: albumId || null,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Chỉnh sửa bài hát"
      subtitle={`File gốc: ${song.fileName} (${song.format})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3.5 rounded-xl bg-[#242424] p-3">
          <img
            src={song.coverUrl}
            alt={song.title}
            className="h-14 w-14 rounded-lg object-cover"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{song.title}</p>
            <p className="truncate text-xs text-[#B3B3B3]">
              Chuyển album không làm thay đổi file nhạc gốc trên server.
            </p>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase">
            Tên bài hát *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#1DB954]"
          />
          {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase">
            Nghệ sĩ
          </label>
          <input
            type="text"
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#1DB954]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase">
            Album (tối đa 1 album)
          </label>
          <select
            value={albumId}
            onChange={(e) => setAlbumId(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#1DB954]"
          >
            <option value="">Chưa có album</option>
            {albums.map((alb) => (
              <option key={alb.id} value={alb.id}>
                {alb.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black transition-colors hover:bg-[#1ed760]"
          >
            Lưu thay đổi
          </button>
        </div>
      </form>
    </Modal>
  );
}
