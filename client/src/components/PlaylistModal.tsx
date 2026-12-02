import { useEffect, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { Modal } from './Modal';
import type { Playlist, Song } from '../types/music';

interface PlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingPlaylist: Playlist | null;
  initialSong?: Song | null;
  onSubmit: (data: {
    name: string;
    description: string;
    coverPath: string | null;
    accentColor: string;
    songId?: string;
  }) => Promise<void> | void;
}

const ACCENT_PRESETS = ['#1DB954', '#0EA5E9', '#8B5CF6', '#EC4899', '#F59E0B', '#EF4444'];

export function PlaylistModal({
  isOpen,
  onClose,
  editingPlaylist,
  initialSong,
  onSubmit,
}: PlaylistModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverPath, setCoverPath] = useState<string | null>(null);
  const [accentColor, setAccentColor] = useState('#1DB954');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingPlaylist) {
      setName(editingPlaylist.name);
      setDescription(editingPlaylist.description);
      setCoverPath(editingPlaylist.rawCoverPath);
      setAccentColor(editingPlaylist.accentColor || '#1DB954');
    } else {
      setName('');
      setDescription('');
      setCoverPath(null);
      setAccentColor('#1DB954');
    }
  }, [editingPlaylist, isOpen]);

  const handleCoverFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverPath(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        coverPath,
        accentColor,
        songId: !editingPlaylist && initialSong ? initialSong.id : undefined,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingPlaylist ? 'Chỉnh sửa Playlist' : 'Tạo Playlist mới'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!editingPlaylist && initialSong && (
          <div className="flex items-center gap-3 rounded-xl border border-[#1DB954]/30 bg-[#1DB954]/10 p-3">
            <img
              src={initialSong.coverUrl}
              alt={initialSong.title}
              className="h-10 w-10 rounded-md object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-[#1DB954] uppercase">
                Thêm sẵn bài hát đầu tiên
              </p>
              <p className="truncate text-sm font-bold text-white">{initialSong.title}</p>
              <p className="truncate text-xs text-[#B3B3B3]">{initialSong.artist}</p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-4 sm:flex-row">
          {/* Cover Picker */}
          <div className="flex flex-col items-center gap-2">
            <label className="group relative flex h-32 w-32 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/20 bg-[#121212] transition-colors hover:border-[#1DB954]">
              {coverPath ? (
                <img src={coverPath} alt="Playlist cover" className="h-full w-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-1 text-[#B3B3B3]">
                  <ImagePlus className="h-6 w-6" />
                  <span className="text-[11px] font-medium">Ảnh bìa</span>
                </div>
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleCoverFile}
                className="hidden"
              />
            </label>
            {coverPath && (
              <button
                type="button"
                onClick={() => setCoverPath(null)}
                className="inline-flex items-center gap-1 text-[11px] text-[#B3B3B3] hover:text-white"
              >
                <X className="h-3 w-3" /> Bỏ ảnh bìa
              </button>
            )}
          </div>

          <div className="flex-1 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#B3B3B3]">
                Tên Playlist *
              </label>
              <input
                type="text"
                required
                maxLength={150}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Nhạc làm việc tập trung"
                className="w-full rounded-lg border border-white/10 bg-[#121212] px-3 py-2 text-sm text-white placeholder-[#727272] outline-none focus:border-[#1DB954]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#B3B3B3]">
                Mô tả (không bắt buộc)
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Thêm mô tả ngắn cho playlist của bạn..."
                className="w-full resize-none rounded-lg border border-white/10 bg-[#121212] px-3 py-2 text-sm text-white placeholder-[#727272] outline-none focus:border-[#1DB954]"
              />
            </div>
          </div>
        </div>

        {/* Accent color */}
        <div>
          <span className="mb-2 block text-xs font-semibold text-[#B3B3B3]">Màu chủ đạo</span>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_PRESETS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setAccentColor(color)}
                aria-label={`Chọn màu ${color}`}
                className={`h-7 w-7 rounded-full border-2 transition-transform ${
                  accentColor === color ? 'scale-110 border-white' : 'border-transparent'
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!name.trim() || isSaving}
            className="rounded-full bg-[#1DB954] px-5 py-2 text-xs font-bold text-black transition-colors hover:bg-[#1ed760] disabled:opacity-40"
          >
            {isSaving ? 'Đang lưu...' : editingPlaylist ? 'Lưu thay đổi' : 'Tạo Playlist'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
