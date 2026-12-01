import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  FileAudio,
  Trash2,
  Plus,
  AlertTriangle,
  ImagePlus,
  CheckCircle2,
  Sparkles,
  Info,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useToast } from '../contexts/ToastContext';
import type { AudioFormat, Song, UploadDraftItem } from '../types/music';
import { DEFAULT_SINGLE_COVER, PRESET_COVERS } from '../utils/artwork';
import { formatFileSize } from '../utils/format';

interface UploadPageProps {
  onOpenCreateAlbum: () => void;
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
  return { title: base || 'Untitled Track', artist: 'Unknown Artist' };
}

export function UploadPage({ onOpenCreateAlbum }: UploadPageProps) {
  const { albums, allSongs, addMockSongsToSession } = useMusic();
  const { showToast } = useToast();

  const [drafts, setDrafts] = useState<UploadDraftItem[]>([]);
  const [bulkAlbumId, setBulkAlbumId] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const checkDuplicate = (fileName: string): { isDuplicate: boolean; reason?: string } => {
    const normalized = fileName.toLowerCase();
    const existing = allSongs.find((s) => s.fileName.toLowerCase() === normalized);
    if (existing) {
      return {
        isDuplicate: true,
        reason: existing.isDeleted
          ? 'File đã tồn tại trong Thùng rác Admin (không tự ý ghi đè).'
          : 'File đã tồn tại trong thư viện (sẽ không tự ý ghi đè).',
      };
    }
    const existsInDrafts = drafts.some((d) => d.fileName.toLowerCase() === normalized);
    if (existsInDrafts) {
      return {
        isDuplicate: true,
        reason: 'File bị trùng trong danh sách chờ tải lên.',
      };
    }
    return { isDuplicate: false };
  };

  const addFilesToQueue = (files: FileList | File[]) => {
    const incoming: UploadDraftItem[] = [];
    let rejectedCount = 0;

    Array.from(files).forEach((file, idx) => {
      const format = detectFormat(file.name);
      if (!format) {
        rejectedCount += 1;
        return;
      }
      const { title, artist } = parseTitleArtist(file.name);
      const dup = checkDuplicate(file.name);
      const selectedAlbum = albums.find((a) => a.id === bulkAlbumId);

      incoming.push({
        id: `draft-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name,
        fileSize: file.size,
        format,
        title,
        artist,
        albumId: bulkAlbumId || null,
        coverUrl: selectedAlbum ? selectedAlbum.coverUrl : DEFAULT_SINGLE_COVER,
        coverSource: selectedAlbum ? 'embedded' : 'default',
        isDuplicate: dup.isDuplicate,
        duplicateReason: dup.reason,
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
      setDrafts((prev) => [...prev, ...incoming]);
      showToast({
        type: 'info',
        title: `Đã thêm ${incoming.length} file vào danh sách chờ`,
        message: 'Bạn có thể chỉnh sửa metadata riêng cho từng bài trước khi mô phỏng tải lên.',
      });
    }
  };

  const handleAddSampleFiles = () => {
    const sampleItems: UploadDraftItem[] = [
      {
        id: `draft-sample-1-${Date.now()}`,
        fileName: 'Lofi_Girl - Midnight_Study.flac',
        fileSize: 28940697,
        format: 'FLAC',
        title: 'Midnight Study',
        artist: 'Lofi Girl',
        albumId: bulkAlbumId || albums[1]?.id || null,
        coverUrl: PRESET_COVERS[4].url,
        coverSource: 'embedded',
        isDuplicate: false,
        status: 'pending',
        progress: 0,
      },
      {
        id: `draft-sample-2-${Date.now()}`,
        fileName: '01_Neon_Boulevard.flac',
        fileSize: 31457280,
        format: 'FLAC',
        title: 'Neon Boulevard',
        artist: 'Kairo Synth',
        albumId: bulkAlbumId || albums[0]?.id || null,
        coverUrl: PRESET_COVERS[1].url,
        coverSource: 'embedded',
        isDuplicate: true,
        duplicateReason: 'File trùng tên với bài hát đã có trong thư viện (không tự ý ghi đè).',
        status: 'pending',
        progress: 0,
      },
      {
        id: `draft-sample-3-${Date.now()}`,
        fileName: 'Acoustic_Sketch_2026.m4a',
        fileSize: 6420480,
        format: 'M4A',
        title: 'Acoustic Sketch 2026',
        artist: 'Personal Recording',
        albumId: bulkAlbumId || null,
        coverUrl: DEFAULT_SINGLE_COVER,
        coverSource: 'default',
        isDuplicate: false,
        status: 'pending',
        progress: 0,
      },
    ];
    setDrafts((prev) => [...prev, ...sampleItems]);
    showToast({
      type: 'info',
      title: 'Đã thêm 3 file mẫu vào danh sách chờ',
      message: 'Bao gồm 1 file cảnh báo trùng để kiểm tra Business Rule #10.',
    });
  };

  const updateDraft = (id: string, patch: Partial<UploadDraftItem>) => {
    setDrafts((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((item) => item.id !== id));
  };

  const handleApplyBulkAlbum = (albumId: string) => {
    setBulkAlbumId(albumId);
    const alb = albums.find((a) => a.id === albumId);
    setDrafts((prev) =>
      prev.map((item) => ({
        ...item,
        albumId: albumId || null,
        coverUrl:
          item.coverSource === 'manual'
            ? item.coverUrl
            : alb
              ? alb.coverUrl
              : DEFAULT_SINGLE_COVER,
      }))
    );
  };

  const handleManualArtwork = (draftId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateDraft(draftId, { coverUrl: reader.result, coverSource: 'manual' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSimulateUpload = () => {
    const validDrafts = drafts.filter((d) => !d.isDuplicate && d.status !== 'simulated');
    if (validDrafts.length === 0) {
      showToast({
        type: 'warning',
        title: 'Không có file hợp lệ để mô phỏng',
        message: 'Hãy thêm file mới hoặc xóa file bị cảnh báo trùng trước khi tiếp tục.',
      });
      return;
    }

    setIsSimulating(true);
    setDrafts((prev) =>
      prev.map((d) => (d.isDuplicate ? d : { ...d, status: 'simulating', progress: 25 }))
    );

    window.setTimeout(() => {
      setDrafts((prev) =>
        prev.map((d) => (d.isDuplicate ? d : { ...d, progress: 70 }))
      );
    }, 350);

    window.setTimeout(() => {
      const now = new Date().toISOString();
      const newMockSongs: Song[] = validDrafts.map((d, index) => ({
        id: `song-mock-${Date.now()}-${index}`,
        title: d.title.trim() || d.fileName,
        artist: d.artist.trim() || 'Unknown Artist',
        albumId: d.albumId,
        duration: 195 + index * 27,
        format: d.format,
        fileSize: d.fileSize,
        fileName: d.fileName,
        coverUrl: d.coverUrl,
        addedAt: now,
        playCount: 0,
      }));

      addMockSongsToSession(newMockSongs);
      setDrafts((prev) =>
        prev.map((d) => (d.isDuplicate ? d : { ...d, status: 'simulated', progress: 100 }))
      );
      setIsSimulating(false);

      showToast({
        type: 'success',
        title: `Mô phỏng hoàn tất (${newMockSongs.length} bài hát)`,
        message:
          'Phase 1 Mock UI: File chưa được lưu lên Cloud Storage (sẽ kết nối backend ở Phase 3).',
      });
    }, 850);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Tải nhạc lên</h1>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            Hỗ trợ nhiều file cùng lúc: MP3, WAV, FLAC, M4A. Chỉnh sửa riêng từng bài trước khi tải.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddSampleFiles}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-[#1DB954]/40 bg-[#1DB954]/10 px-4 py-2 text-xs font-semibold text-[#1DB954] transition-colors hover:bg-[#1DB954]/20"
        >
          <Sparkles className="h-4 w-4" />
          <span>Thêm 3 file mẫu để thử UI</span>
        </button>
      </div>

      {/* Phase 1 Transparency Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-sky-500/20 bg-sky-500/10 p-3.5 text-xs text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-white">Chế độ Phase 1 (Mock UI):</strong> Giao diện
          cho phép kéo thả, kiểm tra trùng tên, chỉnh sửa metadata, chọn ảnh bìa thủ công và mô phỏng
          tiến trình tải lên trong phiên hiện tại. Lưu file thực tế lên Cloud Storage trên Cloud
          Server sẽ được triển khai ở Phase 3.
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
        <h2 className="text-base font-bold text-white">Kéo & thả file nhạc vào đây</h2>
        <p className="mt-1 text-xs text-[#B3B3B3]">
          Hỗ trợ nhiều file định dạng MP3, WAV, FLAC, M4A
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
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-bold text-black transition-colors hover:bg-white/90"
        >
          Chọn file từ máy tính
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
          onClick={onOpenCreateAlbum}
          className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tạo album mới ngay</span>
        </button>
      </div>

      {/* Pending File List */}
      {drafts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Danh sách chờ tải lên ({drafts.length} file)
            </h2>
            <button
              type="button"
              onClick={() => setDrafts([])}
              disabled={isSimulating}
              className="text-xs font-semibold text-[#B3B3B3] hover:text-rose-400 disabled:opacity-40"
            >
              Xóa tất cả
            </button>
          </div>

          <div className="space-y-3">
            {drafts.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 ${
                  item.isDuplicate
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : item.status === 'simulated'
                      ? 'border-[#1DB954]/40 bg-[#1DB954]/5'
                      : 'border-white/10 bg-[#181818]'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                  {/* Artwork Preview + Manual Override */}
                  <div className="flex items-center gap-3 lg:w-24 lg:flex-col lg:items-center">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#242424]">
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                      <label
                        title="Tải ảnh bìa thủ công (ưu tiên hơn ảnh nhúng)"
                        className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center bg-black/60 text-[10px] font-medium text-white opacity-0 transition-opacity hover:opacity-100"
                      >
                        <ImagePlus className="mb-0.5 h-4 w-4" />
                        <span>Đổi ảnh</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleManualArtwork(item.id, e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-[#B3B3B3]">
                      {item.coverSource === 'manual'
                        ? 'Ảnh thủ công'
                        : item.coverSource === 'embedded'
                          ? 'Ảnh nhúng'
                          : 'Mặc định'}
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

                      <button
                        type="button"
                        onClick={() => removeDraft(item.id)}
                        disabled={isSimulating}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#B3B3B3] hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa</span>
                      </button>
                    </div>

                    {item.isDuplicate && (
                      <div className="flex items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-300">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{item.duplicateReason}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#B3B3B3]">
                          Tên bài hát
                        </label>
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => updateDraft(item.id, { title: e.target.value })}
                          className="w-full rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white outline-none focus:border-[#1DB954]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#B3B3B3]">
                          Nghệ sĩ
                        </label>
                        <input
                          type="text"
                          value={item.artist}
                          onChange={(e) => updateDraft(item.id, { artist: e.target.value })}
                          className="w-full rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white outline-none focus:border-[#1DB954]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#B3B3B3]">
                          Album
                        </label>
                        <select
                          value={item.albumId ?? ''}
                          onChange={(e) => {
                            const nextAlbumId = e.target.value || null;
                            const alb = albums.find((a) => a.id === nextAlbumId);
                            updateDraft(item.id, {
                              albumId: nextAlbumId,
                              coverUrl:
                                item.coverSource === 'manual'
                                  ? item.coverUrl
                                  : alb
                                    ? alb.coverUrl
                                    : DEFAULT_SINGLE_COVER,
                            });
                          }}
                          className="w-full rounded-lg border border-white/10 bg-[#242424] px-3 py-2 text-sm text-white outline-none focus:border-[#1DB954]"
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
                    {(item.status === 'simulating' || item.status === 'simulated') && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-medium text-[#1DB954]">
                            {item.status === 'simulated' && (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            {item.status === 'simulated'
                              ? 'Đã thêm vào danh sách mẫu (Phase 1)'
                              : 'Đang mô phỏng tải lên...'}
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
              onClick={() => setDrafts([])}
              disabled={isSimulating}
              className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-40"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSimulateUpload}
              disabled={isSimulating}
              className="rounded-full bg-[#1DB954] px-6 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#1ed760] disabled:opacity-50"
            >
              {isSimulating ? 'Đang mô phỏng...' : 'Tải lên (Mô phỏng Phase 1)'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
