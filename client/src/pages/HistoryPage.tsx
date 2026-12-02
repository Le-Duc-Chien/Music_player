import { useState } from 'react';
import {
  FolderPlus,
  History,
  ListPlus,
  Pause,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { ConfirmModal } from '../components/ConfirmModal';
import type { Song } from '../types/music';
import { formatDuration } from '../utils/format';

interface HistoryPageProps {
  onAddToPlaylist: (song: Song) => void;
}

function formatPlayedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function HistoryPage({ onAddToPlaylist }: HistoryPageProps) {
  const {
    listeningHistory,
    currentSong,
    isPlaying,
    playSong,
    togglePlay,
    addToQueue,
    deleteHistoryEntry,
    clearListeningHistory,
    navigateTo,
  } = useMusic();

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Lịch sử nghe nhạc</h1>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            {listeningHistory.length} lượt nghe gần nhất · Chỉ ghi nhận khi nghe đủ ngưỡng hợp lệ
          </p>
        </div>

        {listeningHistory.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex w-fit items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
          >
            <Trash2 className="h-4 w-4" />
            <span>Xóa toàn bộ lịch sử</span>
          </button>
        )}
      </div>

      {listeningHistory.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-16 text-center">
          <History className="mb-3 h-10 w-10 text-[#727272]" />
          <h2 className="text-base font-bold text-white">Chưa có lịch sử nghe nhạc</h2>
          <p className="mt-1 max-w-sm text-sm text-[#B3B3B3]">
            Các bài hát bạn nghe tối thiểu 30 giây (hoặc 50% thời lượng bài ngắn) sẽ xuất hiện tại
            đây.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('songs')}
            className="mt-4 rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
          >
            Mở kho nhạc
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-[#181818]">
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_160px_80px_120px] items-center gap-3 border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase md:grid">
            <span>Bài hát</span>
            <span>Album</span>
            <span>Thời điểm nghe</span>
            <span className="text-right">Thời lượng</span>
            <span className="text-right">Thao tác</span>
          </div>

          <div className="divide-y divide-white/5">
            {listeningHistory.map((entry) => {
              const { song } = entry;
              const isCurrent = currentSong?.id === song.id;
              return (
                <div
                  key={entry.id}
                  className={`group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[#242424] md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_160px_80px_120px] md:px-4 ${
                    isCurrent ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <div
                    onClick={() => (isCurrent ? togglePlay() : playSong(song.id))}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                  >
                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md">
                      <img
                        src={song.coverUrl}
                        alt={song.title}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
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
                        {song.artist}
                        <span className="md:hidden"> · {formatPlayedAt(entry.playedAt)}</span>
                      </p>
                    </div>
                  </div>

                  <span className="hidden truncate text-sm text-[#B3B3B3] md:block">
                    {entry.albumName ?? '—'}
                  </span>

                  <span className="hidden text-xs text-[#B3B3B3] md:block">
                    {formatPlayedAt(entry.playedAt)}
                  </span>

                  <span className="hidden text-right text-xs tabular-nums text-[#B3B3B3] md:block">
                    {formatDuration(song.duration)}
                  </span>

                  <div className="flex shrink-0 items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onAddToPlaylist(song)}
                      title="Thêm vào Playlist"
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
                    >
                      <FolderPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => addToQueue(song.id)}
                      title="Thêm vào hàng đợi"
                      className="hidden rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white sm:inline-flex"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteHistoryEntry(entry.id)}
                      title="Xóa bản ghi này"
                      aria-label="Xóa bản ghi này"
                      className="rounded-lg p-1.5 text-[#B3B3B3] hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => void clearListeningHistory()}
        title="Xóa toàn bộ lịch sử nghe?"
        description="Hành động này sẽ xóa toàn bộ danh sách lịch sử nghe của riêng tài khoản bạn và không thể khôi phục."
        confirmLabel="Xóa toàn bộ"
      />
    </div>
  );
}
