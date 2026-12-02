import { X, Play, Trash2, ListMusic, ArrowUp, ArrowDown } from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { formatDuration } from '../utils/format';

export function QueueDrawer() {
  const {
    isQueueOpen,
    setIsQueueOpen,
    queue,
    currentSong,
    playSong,
    removeFromQueue,
    reorderQueue,
    clearQueue,
  } = useMusic();

  if (!isQueueOpen) return null;

  const currentIndex = queue.findIndex((s) => s.id === currentSong?.id);
  const upNextOffset = currentIndex >= 0 ? currentIndex + 1 : 0;
  const upNext = queue.slice(upNextOffset);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setIsQueueOpen(false);
      }}
    >
      <aside className="flex h-full w-full max-w-sm flex-col border-l border-white/10 bg-[#181818] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <ListMusic className="h-5 w-5" style={{ color: 'var(--user-accent)' }} />
            <h2 className="text-base font-bold text-white">Hàng đợi phát</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsQueueOpen(false)}
            className="rounded-full p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
            aria-label="Đóng hàng đợi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-28 md:pb-6">
          {currentSong && (
            <div className="mb-6">
              <p className="mb-2 text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase">
                Đang phát
              </p>
              <div className="flex items-center gap-3 rounded-xl bg-[#242424] p-2.5">
                <img
                  src={currentSong.coverUrl}
                  alt={currentSong.title}
                  className="h-11 w-11 rounded-md object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-sm font-semibold"
                    style={{ color: 'var(--user-accent)' }}
                  >
                    {currentSong.title}
                  </p>
                  <p className="truncate text-xs text-[#B3B3B3]">{currentSong.artist}</p>
                </div>
                <span className="text-xs tabular-nums text-[#B3B3B3]">
                  {formatDuration(currentSong.duration)}
                </span>
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase">
                Tiếp theo ({upNext.length})
              </p>
              {upNext.length > 0 && (
                <button
                  type="button"
                  onClick={clearQueue}
                  className="text-xs font-semibold text-[#B3B3B3] hover:text-rose-400"
                >
                  Xóa hàng đợi
                </button>
              )}
            </div>

            {upNext.length === 0 ? (
              <p className="rounded-xl bg-[#121212] p-4 text-center text-xs text-[#B3B3B3]">
                Không còn bài hát nào trong hàng đợi.
              </p>
            ) : (
              <div className="space-y-1">
                {upNext.map((song, localIdx) => {
                  const absoluteIdx = upNextOffset + localIdx;
                  return (
                    <div
                      key={song.id}
                      className="group flex items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-[#242424]"
                    >
                      <button
                        type="button"
                        onClick={() => playSong(song.id)}
                        className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md"
                      >
                        <img
                          src={song.coverUrl}
                          alt={song.title}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
                          <Play className="h-4 w-4 fill-white text-white" />
                        </span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">{song.title}</p>
                        <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={localIdx === 0}
                          onClick={() => reorderQueue(absoluteIdx, absoluteIdx - 1)}
                          className="rounded p-1 text-[#727272] hover:bg-white/10 hover:text-white disabled:opacity-25"
                          title="Đẩy lên"
                          aria-label="Đẩy lên trong hàng đợi"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={localIdx === upNext.length - 1}
                          onClick={() => reorderQueue(absoluteIdx, absoluteIdx + 1)}
                          className="rounded p-1 text-[#727272] hover:bg-white/10 hover:text-white disabled:opacity-25"
                          title="Đẩy xuống"
                          aria-label="Đẩy xuống trong hàng đợi"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromQueue(song.id)}
                          className="rounded p-1 text-[#727272] hover:bg-white/10 hover:text-rose-400"
                          title="Xóa khỏi hàng đợi"
                          aria-label="Xóa khỏi hàng đợi"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
