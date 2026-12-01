import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Check } from 'lucide-react';
import type { Album } from '../types/music';
import { PRESET_COVERS } from '../utils/artwork';
import { Modal } from './Modal';

interface AlbumModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingAlbum?: Album | null;
  onSubmit: (data: {
    name: string;
    description: string;
    coverUrl: string;
    accentColor: string;
  }) => void;
}

export function AlbumModal({ isOpen, onClose, editingAlbum, onSubmit }: AlbumModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState(PRESET_COVERS[0].url);
  const [accentColor, setAccentColor] = useState(PRESET_COVERS[0].color);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingAlbum) {
      setName(editingAlbum.name);
      setDescription(editingAlbum.description);
      setCoverUrl(editingAlbum.coverUrl);
      setAccentColor(editingAlbum.accentColor);
    } else {
      setName('');
      setDescription('');
      setCoverUrl(PRESET_COVERS[0].url);
      setAccentColor(PRESET_COVERS[0].color);
    }
    setError('');
  }, [editingAlbum, isOpen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Vui lòng nhập tên album.');
      return;
    }
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      coverUrl,
      accentColor,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingAlbum ? 'Chỉnh sửa album' : 'Tạo album mới'}
      subtitle="Ảnh bìa thủ công được ưu tiên hiển thị cho album."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row">
          {/* Cover Preview */}
          <div className="flex flex-col items-center gap-2 sm:w-40 sm:shrink-0">
            <div className="group relative h-36 w-36 overflow-hidden rounded-xl bg-[#242424] shadow-lg">
              <img
                src={coverUrl}
                alt="Album cover preview"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/60 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100"
              >
                <ImagePlus className="h-5 w-5" />
                <span>Đổi ảnh bìa</span>
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs font-medium text-[#1DB954] hover:underline"
            >
              Tải ảnh từ máy
            </button>
          </div>

          {/* Fields */}
          <div className="flex-1 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase">
                Tên album *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Ví dụ: Acoustic Cuối Tuần"
                className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white placeholder-[#727272] outline-none transition-colors focus:border-[#1DB954]"
              />
              {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase">
                Mô tả
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả ngắn về tâm trạng hoặc thể loại của album..."
                className="w-full resize-none rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white placeholder-[#727272] outline-none transition-colors focus:border-[#1DB954]"
              />
            </div>
          </div>
        </div>

        {/* Preset Cover Picker */}
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase">
            Hoặc chọn ảnh bìa mẫu
          </p>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {PRESET_COVERS.map((preset) => {
              const selected = coverUrl === preset.url;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setCoverUrl(preset.url);
                    setAccentColor(preset.color);
                  }}
                  className={`relative aspect-square overflow-hidden rounded-lg border-2 transition-all ${
                    selected
                      ? 'border-[#1DB954] ring-2 ring-[#1DB954]/40'
                      : 'border-transparent hover:border-white/30'
                  }`}
                  title={preset.label}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    className="h-full w-full object-cover"
                  />
                  {selected && (
                    <span className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#1DB954] text-black">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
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
            {editingAlbum ? 'Lưu thay đổi' : 'Tạo album'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
