import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  FileAudio,
  Trash2,
  Plus,
  AlertTriangle,
  ImagePlus,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useToast } from '../contexts/ToastContext';
import type { AudioFormat } from '../types/music';
import type { ServerSongDto } from '../contexts/MusicContext';
import { ApiError, apiUploadWithProgress } from '../services/api';
import { DEFAULT_SINGLE_COVER } from '../utils/artwork';
import { formatFileSize } from '../utils/format';

interface UploadPageProps {
  onOpenCreateAlbum: () => void;
}

interface RealUploadItem {
  id: string;
  file: File;
  coverFile?: File;
  coverPreviewUrl: string;
  coverSource: 'manual' | 'default';
  fileName: string;
  fileSize: number;
  format: AudioFormat;
  title: string;
  artist: string;
  albumId: string | null;
  status: 'pending' | 'uploading' | 'uploaded' | 'duplicate' | 'error';
  progress: number;
  message?: string;
}

const SUPPORTED_EXTS: AudioFormat[] = ['MP3', 'WAV', 'FLAC', 'M4A'];

function detectFormat(fileName: string): AudioFormat | null {
  const ext = fileName.split('.').pop()?.toUpperCase();
  if (ext && SUPPORTED_EXTS.includes(ext as AudioFormat)) {
    return ext as AudioFormat;
  }
  return null;
}

function parseTitleArtist(fileName: string): { title: string; artist: string } {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  const parts = base.split(' - ');
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
  }
  return { title: base || 'Untitled Track', artist: '' };
}

export function UploadPage({ onOpenCreateAlbum }: UploadPageProps) {
  const { albums, registerUploadedSong } = useMusic();
  const { showToast } = useToast();

  const [items, setItems] = useState<RealUploadItem[]>([]);
  const [bulkAlbumId, setBulkAlbumId] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const addFilesToQueue = (files: FileList | File[]) => {
    const incoming: RealUploadItem[] = [];
    let rejectedCount = 0;

    Array.from(files).forEach((file, idx) => {
      const format = detectFormat(file.name);
      if (!format) {
        rejectedCount += 1;
        return;
      }
      const { title, artist } = parseTitleArtist(file.name);
      const selectedAlbum = albums.find((a) => a.id === bulkAlbumId);

      incoming.push({
        id: `upload-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        coverPreviewUrl: selectedAlbum ? selectedAlbum.coverUrl : DEFAULT_SINGLE_COVER,
        coverSource: 'default',
        fileName: file.name,
        fileSize: file.size,
        format,
        title,
        artist,
        albumId: bulkAlbumId || null,
        status: 'pending',
        progress: 0,
      });
    });

    if (rejectedCount > 0) {
      showToast({
        type: 'warning',
        title: `Bỏ qua ${rejectedCount} file không hỗ trợ`,
        message: 'Chỉ hỗ trợ định dạng MP3, WAV, FLAC, M4A.',
      });
    }

    if (incoming.length > 0) {
      setItems((prev) => [...prev, ...incoming]);
    }
  };

  const updateItem = (id: string, patch: Partial<RealUploadItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleApplyBulkAlbum = (albumId: string) => {
    setBulkAlbumId(albumId);
    const alb = albums.find((a) => a.id === albumId);
    setItems((prev) =>
      prev.map((item) =>
        item.status === 'uploaded'
          ? item
          : {
              ...item,
              albumId: albumId || null,
              coverPreviewUrl:
                item.coverSource === 'manual'
                  ? item.coverPreviewUrl
                  : alb
                    ? alb.coverUrl
                    : DEFAULT_SINGLE_COVER,
            }
      )
    );
  };

  const handleManualArtwork = (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateItem(itemId, {
          coverFile: file,
          coverPreviewUrl: reader.result,
          coverSource: 'manual',
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const uploadSingleItem = async (item: RealUploadItem): Promise<'uploaded' | 'duplicate' | 'error'> => {
    updateItem(item.id, { status: 'uploading', progress: 5, message: undefined });

    const formData = new FormData();
    formData.append('file', item.file);
    if (item.title.trim()) formData.append('title', item.title.trim());
    if (item.artist.trim()) formData.append('artist', item.artist.trim());
    if (item.albumId) formData.append('albumId', item.albumId);
    if (item.coverFile) formData.append('cover', item.coverFile);

    try {
      const created = await apiUploadWithProgress<ServerSongDto>(
        '/songs/upload',
        formData,
        (percent) => updateItem(item.id, { progress: percent })
      );

      registerUploadedSong(created);
      updateItem(item.id, {
        status: 'uploaded',
        progress: 100,
        title: created.title,
        artist: created.artist,
        coverPreviewUrl: created.coverUrl || item.coverPreviewUrl,
        message: 'Đã lưu vào Cloud Storage & PostgreSQL.',
      });
      return 'uploaded';
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        updateItem(item.id, {
          status: 'duplicate',
          progress: 0,
          message: err.message,
        });
        return 'duplicate';
      }
      const msg = err instanceof ApiError ? err.message : 'Tải file lên thất bại.';
      updateItem(item.id, {
        status: 'error',
        progress: 0,
        message: msg,
      });
      return 'error';
    }
  };

  const handleUploadAll = async () => {
    if (isUploading) return;
    const targets = items.filter((i) => i.status === 'pending' || i.status === 'error');
    if (targets.length === 0) {
      showToast({
        type: 'warning',
        title: 'Không có file nào đang chờ tải lên',
      });
      return;
    }

    setIsUploading(true);
    let successCount = 0;
    let duplicateCount = 0;
    let errorCount = 0;

    for (const item of targets) {
      const outcome = await uploadSingleItem(item);
      if (outcome === 'uploaded') successCount += 1;
      else if (outcome === 'duplicate') duplicateCount += 1;
      else errorCount += 1;
    }

    setIsUploading(false);

    if (successCount > 0) {
      showToast({
        type: 'success',
        title: `Tải lên thành công ${successCount}/${targets.length} bài hát`,
        message:
          duplicateCount > 0 || errorCount > 0
            ? `Trùng lặp: ${duplicateCount}, Lỗi: ${errorCount}.`
            : 'Tất cả bài hát đã trích xuất metadata và lưu trữ an toàn.',
      });
    } else if (duplicateCount > 0) {
      showToast({
        type: 'warning',
        title: `Phát hiện ${duplicateCount} file trùng lặp (SHA-256)`,
        message: 'Hệ thống không tự ý ghi đè file đã tồn tại.',
      });
    } else {
      showToast({
        type: 'error',
        title: 'Tải lên thất bại',
        message: 'Vui lòng kiểm tra lỗi chi tiết trên từng file và thử lại.',
      });
    }
  };

  const handleRetryOne = async (item: RealUploadItem) => {
    if (isUploading) return;
    setIsUploading(true);
    await uploadSingleItem(item);
    setIsUploading(false);
  };

  const pendingOrErrorCount = items.filter(
    (i) => i.status === 'pending' || i.status === 'error'
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Tải nhạc lên</h1>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            Hỗ trợ nhiều file cùng lúc: MP3, WAV, FLAC, M4A. Tự động trích xuất metadata, ảnh bìa
            nhúng và kiểm tra trùng lặp SHA-256.
          </p>
        </div>
      </div>

      {/* Phase 3 Cloud Storage Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#1DB954]/25 bg-[#1DB954]/10 p-3.5 text-xs text-emerald-100">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1DB954]" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-white">Phase 3 — Real Upload & Cloud Storage:</strong>{' '}
          File được kiểm tra chữ ký định dạng thực (magic bytes), đặt tên UUID an toàn, trích xuất
          metadata &amp; ảnh bìa nhúng trên server và lưu bản ghi vào PostgreSQL.
        </p>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files.length > 0) {
            addFilesToQueue(e.dataTransfer.files);
          }
        }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          isDragging
            ? 'border-[#1DB954] bg-[#1DB954]/10'
            : 'border-white/15 bg-[#181818] hover:border-white/30'
        }`}
      >
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#242424] text-[#1DB954]">
          <UploadCloud className="h-7 w-7" />
        </div>
        <h2 className="text-base font-bold text-white">Kéo &amp; thả file nhạc vào đây</h2>
        <p className="mt-1 text-xs text-[#B3B3B3]">
          Hỗ trợ nhiều file định dạng MP3, WAV, FLAC, M4A (tối đa 100 MB/file)
        </p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".mp3,.wav,.flac,.m4a,audio/*"
          onChange={(e) => {
            if (e.target.files) {
              addFilesToQueue(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />
        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-bold text-black transition-colors hover:bg-white/90 disabled:opacity-50"
        >
          Chọn file từ thiết bị
        </button>
      </div>

      {/* Bulk Album Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-[#181818] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase">
            Album chung cho danh sách:
          </label>
          <select
            value={bulkAlbumId}
            disabled={isUploading}
            onChange={(e) => handleApplyBulkAlbum(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white outline-none focus:border-[#1DB954]"
          >
            <option value="">Chưa có album</option>
            {albums.map((alb) => (
              <option key={alb.id} value={alb.id}>
                {alb.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={isUploading}
          onClick={onOpenCreateAlbum}
          className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tạo album mới ngay</span>
        </button>
      </div>

      {/* Pending File List */}
      {items.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Danh sách tải lên ({items.length} file)
            </h2>
            <button
              type="button"
              onClick={() => setItems([])}
              disabled={isUploading}
              className="text-xs font-semibold text-[#B3B3B3] hover:text-rose-400 disabled:opacity-40"
            >
              Xóa danh sách
            </button>
          </div>

          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 ${
                  item.status === 'duplicate'
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : item.status === 'error'
                      ? 'border-rose-500/40 bg-rose-500/5'
                      : item.status === 'uploaded'
                        ? 'border-[#1DB954]/40 bg-[#1DB954]/5'
                        : 'border-white/10 bg-[#181818]'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                  {/* Artwork Preview + Manual Override */}
                  <div className="flex items-center gap-3 lg:w-24 lg:flex-col lg:items-center">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#242424]">
                      <img
                        src={item.coverPreviewUrl}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                      {item.status !== 'uploaded' && (
                        <label
                          title="Tải ảnh bìa thủ công (ưu tiên hơn ảnh nhúng)"
                          className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center bg-black/60 text-[10px] font-medium text-white opacity-0 transition-opacity hover:opacity-100"
                        >
                          <ImagePlus className="mb-0.5 h-4 w-4" />
                          <span>Đổi ảnh</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => handleManualArtwork(item.id, e)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-[#B3B3B3]">
                      {item.coverSource === 'manual' ? 'Ảnh thủ công' : 'Tự động'}
                    </span>
                  </div>

                  {/* Metadata Inputs */}
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileAudio className="h-4 w-4 shrink-0 text-[#1DB954]" />
                        <span className="truncate text-xs font-medium text-[#B3B3B3]">
                          {item.fileName}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {item.format}
                        </span>
                        <span className="text-xs text-[#727272]">
                          {formatFileSize(item.fileSize)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {item.status === 'error' && (
                          <button
                            type="button"
                            disabled={isUploading}
                            onClick={() => void handleRetryOne(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Thử lại</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          disabled={isUploading}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#B3B3B3] hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>

                    {item.status === 'duplicate' && item.message && (
                      <div className="flex items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-300">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{item.message}</span>
                      </div>
                    )}

                    {item.status === 'error' && item.message && (
                      <div className="flex items-center gap-2 rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                        <XCircle className="h-4 w-4 shrink-0" />
                        <span>{item.message}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#B3B3B3]">
                          Tên bài hát (để trống = đọc từ metadata)
                        </label>
                        <input
                          type="text"
                          disabled={item.status === 'uploaded' || isUploading}
                          value={item.title}
                          onChange={(e) => updateItem(item.id, { title: e.target.value })}
                          className="w-full rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white outline-none focus:border-[#1DB954] disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#B3B3B3]">
                          Nghệ sĩ (để trống = đọc từ metadata)
                        </label>
                        <input
                          type="text"
                          disabled={item.status === 'uploaded' || isUploading}
                          value={item.artist}
                          onChange={(e) => updateItem(item.id, { artist: e.target.value })}
                          placeholder="Tự động trích xuất..."
                          className="w-full rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white placeholder-[#727272] outline-none focus:border-[#1DB954] disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#B3B3B3]">
                          Album
                        </label>
                        <select
                          disabled={item.status === 'uploaded' || isUploading}
                          value={item.albumId ?? ''}
                          onChange={(e) => {
                            const nextAlbumId = e.target.value || null;
                            const alb = albums.find((a) => a.id === nextAlbumId);
                            updateItem(item.id, {
                              albumId: nextAlbumId,
                              coverPreviewUrl:
                                item.coverSource === 'manual'
                                  ? item.coverPreviewUrl
                                  : alb
                                    ? alb.coverUrl
                                    : DEFAULT_SINGLE_COVER,
                            });
                          }}
                          className="w-full rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white outline-none focus:border-[#1DB954] disabled:opacity-60"
                        >
                          <option value="">Chưa có album</option>
                          {albums.map((alb) => (
                            <option key={alb.id} value={alb.id}>
                              {alb.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    {(item.status === 'uploading' || item.status === 'uploaded') && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-medium text-[#1DB954]">
                            {item.status === 'uploaded' && (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            {item.status === 'uploaded'
                              ? item.message ?? 'Tải lên thành công'
                              : 'Đang tải lên & trích xuất metadata...'}
                          </span>
                          <span className="tabular-nums text-[#B3B3B3]">{item.progress}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-[#1DB954] transition-all duration-300"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setItems([])}
              disabled={isUploading}
              className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-40"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => void handleUploadAll()}
              disabled={isUploading || pendingOrErrorCount === 0}
              className="rounded-full bg-[#1DB954] px-6 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#1ed760] disabled:opacity-50"
            >
              {isUploading
                ? 'Đang tải lên...'
                : `Tải lên (${pendingOrErrorCount} file)`}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
