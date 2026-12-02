import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  ListMusic,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { formatDuration } from '../utils/format';

export function MobilePlayerScreen() {
  const {
    isMobilePlayerOpen,
    setIsMobilePlayerOpen,
    setIsQueueOpen,
    currentSong,
    getAlbumById,
    isPlaying,
    isBuffering,
    playbackError,
    currentTime,
    audioDuration,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    playbackRate,
    togglePlay,
    retryPlayback,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    setPlaybackRate,
  } = useMusic();

  if (!isMobilePlayerOpen) return null;

  const album = getAlbumById(currentSong?.albumId ?? null);
  const duration = audioDuration > 0 ? audioDuration : currentSong?.duration ?? 0;
  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const effectiveVolume = isMuted ? 0 : volume;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gradient-to-b from-[#242424] via-[#121212] to-black px-6 pt-4 pb-8 md:hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsMobilePlayerOpen(false)}
          className="rounded-full p-2 text-white hover:bg-white/10"
          aria-label="Thu gọn trình phát"
        >
          <ChevronDown className="h-6 w-6" />
        </button>
        <div className="text-center">
          <p className="text-[11px] font-semibold tracking-wider text-[#B3B3B3] uppercase">
            {isBuffering ? 'Đang tải âm thanh...' : 'Đang phát'}
          </p>
          <p className="max-w-[200px] truncate text-xs font-medium text-white">
            {album?.name ?? 'Bài hát lẻ'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsMobilePlayerOpen(false);
            setIsQueueOpen(true);
          }}
          className="rounded-full p-2 text-white hover:bg-white/10"
          aria-label="Mở hàng đợi"
        >
          <ListMusic className="h-5 w-5" />
        </button>
      </div>

      {/* Large Artwork */}
      <div className="my-auto flex flex-col items-center py-4">
        <div className="aspect-square w-full max-w-[300px] overflow-hidden rounded-2xl bg-[#181818] shadow-2xl">
          {currentSong ? (
            <img
              src={currentSong.coverUrl}
              alt={currentSong.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-5xl text-[#727272]">
              ♪
            </div>
          )}
        </div>
      </div>

      {/* Track Metadata */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold text-white">
            {currentSong?.title ?? 'Chưa chọn bài hát'}
          </h2>
          <p className="truncate text-sm text-[#B3B3B3]">
            {currentSong?.artist ?? 'Chọn bài hát từ thư viện'}
          </p>
        </div>
        {currentSong && (
          <span className="shrink-0 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-xs font-bold text-[#1DB954]">
            {currentSong.format}
          </span>
        )}
      </div>

      {/* Seek Bar */}
      <div className="mb-6">
        <div className="relative flex items-center">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-[#1DB954]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => seekTo(Number(e.target.value))}
            disabled={!currentSong}
            aria-label="Tiến trình bài hát"
            className="music-slider always-show-thumb absolute inset-0 h-5 w-full"
          />
        </div>
        <div className="mt-2 flex justify-between text-xs tabular-nums text-[#B3B3B3]">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>

      {/* Main Controls */}
      <div className="mb-6 flex items-center justify-between">
        <button
          type="button"
          onClick={toggleShuffle}
          className={`p-2 ${isShuffle ? 'text-[#1DB954]' : 'text-[#B3B3B3]'}`}
          aria-label="Phát ngẫu nhiên"
        >
          <Shuffle className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={prevTrack}
          className="p-2 text-white"
          aria-label="Bài trước"
        >
          <SkipBack className="h-7 w-7 fill-current" />
        </button>

        <button
          type="button"
          onClick={togglePlay}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-xl active:scale-95"
          aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
        >
          {isPlaying ? (
            <Pause className="h-7 w-7 fill-current" />
          ) : (
            <Play className="ml-1 h-7 w-7 fill-current" />
          )}
        </button>

        <button
          type="button"
          onClick={nextTrack}
          className="p-2 text-white"
          aria-label="Bài tiếp theo"
        >
          <SkipForward className="h-7 w-7 fill-current" />
        </button>

        <button
          type="button"
          onClick={cycleRepeat}
          className={`p-2 ${repeatMode !== 'off' ? 'text-[#1DB954]' : 'text-[#B3B3B3]'}`}
          aria-label="Lặp lại"
        >
          {repeatMode === 'one' ? (
            <Repeat1 className="h-5 w-5" />
          ) : (
            <Repeat className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Playback Error on Mobile */}
      {playbackError && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
          <span className="truncate">{playbackError}</span>
          <button
            type="button"
            onClick={retryPlayback}
            className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 font-semibold text-white"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Volume + Speed */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            const speeds = [0.5, 0.75, 1, 1.25, 1.5] as const;
            const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
            setPlaybackRate(next);
          }}
          className="rounded-md border border-white/15 px-2 py-0.5 text-xs font-bold tabular-nums text-white"
        >
          {playbackRate}x
        </button>
        <button
          type="button"
          onClick={toggleMute}
          className="text-[#B3B3B3]"
          aria-label="Âm lượng"
        >
          {effectiveVolume === 0 ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>
        <div className="relative flex flex-1 items-center">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-white"
              style={{ width: `${Math.round(effectiveVolume * 100)}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={effectiveVolume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Âm lượng"
            className="music-slider always-show-thumb absolute inset-0 h-5 w-full"
          />
        </div>
      </div>
    </div>
  );
}
