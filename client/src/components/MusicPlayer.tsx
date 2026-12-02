import { useEffect } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  Volume1,
  VolumeX,
  ListMusic,
  ChevronUp,
  Loader2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { PLAYBACK_RATES, type PlaybackRate } from '../types/music';
import { formatDuration } from '../utils/format';

export function MusicPlayer() {
  const {
    currentSong,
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
    isQueueOpen,
    setIsQueueOpen,
    setIsMobilePlayerOpen,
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
    openAlbum,
  } = useMusic();

  // Keyboard shortcut: Space toggles play/pause when not typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      e.preventDefault();
      togglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay]);

  const duration = audioDuration > 0 ? audioDuration : currentSong?.duration ?? 0;
  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const effectiveVolume = isMuted ? 0 : volume;

  const VolumeIcon =
    effectiveVolume === 0 ? VolumeX : effectiveVolume < 0.5 ? Volume1 : Volume2;

  const cycleSpeed = () => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate);
    const next: PlaybackRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
  };

  return (
    <>
      {/* Mobile Mini Player (< 768px) */}
      <div className="fixed inset-x-2 bottom-[66px] z-30 md:hidden">
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#202020]/95 shadow-2xl backdrop-blur-md">
          {/* Thin Progress Line */}
          <div className="h-0.5 w-full bg-white/15">
            <div
              className="h-full transition-[width] duration-150"
              style={{ width: `${progressPercent}%`, backgroundColor: 'var(--user-accent)' }}
            />
          </div>

          <div className="flex items-center justify-between gap-2.5 px-2.5 py-2">
            <button
              type="button"
              onClick={() => setIsMobilePlayerOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              {currentSong ? (
                <img
                  src={currentSong.coverUrl}
                  alt={currentSong.title}
                  className="h-10 w-10 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#2a2a2a] text-xs text-[#B3B3B3]">
                  ♪
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  {currentSong?.title ?? 'Chưa chọn bài hát'}
                </p>
                <p className="truncate text-xs text-[#B3B3B3]">
                  {playbackError
                    ? 'Lỗi phát nhạc — nhấn để xem'
                    : currentSong?.artist ?? 'Chọn bài hát để phát'}
                </p>
              </div>
              <ChevronUp className="h-4 w-4 shrink-0 text-[#B3B3B3]" />
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={togglePlay}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black"
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
              >
                {isBuffering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={nextTrack}
                className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/10"
                aria-label="Bài tiếp theo"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop & Tablet Bottom Player (>= 768px) */}
      <footer className="hidden shrink-0 flex-col border-t border-white/10 bg-[#181818] md:flex">
        {/* Inline Playback Error Bar (non-blocking, with Retry & Skip) */}
        {playbackError && (
          <div className="flex items-center justify-between gap-3 border-b border-rose-500/20 bg-rose-500/10 px-4 py-1.5 text-xs text-rose-200 lg:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span className="truncate">{playbackError}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={retryPlayback}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Thử lại</span>
              </button>
              <button
                type="button"
                onClick={nextTrack}
                className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                Bài tiếp
              </button>
            </div>
          </div>
        )}

        <div className="flex h-[88px] items-center justify-between gap-4 px-4 lg:px-6">
          {/* Left: Track Info */}
          <div className="flex w-[28%] min-w-[200px] items-center gap-3.5">
            {currentSong ? (
              <>
                <img
                  src={currentSong.coverUrl}
                  alt={currentSong.title}
                  className="h-14 w-14 shrink-0 rounded-lg object-cover shadow-md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-white">{currentSong.title}</p>
                    <span className="hidden shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[#B3B3B3] xl:inline">
                      {currentSong.format}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#B3B3B3]">{currentSong.artist}</p>
                  {currentSong.albumId && (
                    <button
                      type="button"
                      onClick={() => openAlbum(currentSong.albumId!)}
                      className="mt-0.5 text-[11px] hover:underline"
                      style={{ color: 'var(--user-accent)' }}
                    >
                      Xem album
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3 text-sm text-[#B3B3B3]">
                <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-[#242424]">
                  ♪
                </div>
                <span>Chưa có bài hát đang phát</span>
              </div>
            )}
          </div>

          {/* Center: Playback Controls + Progress Bar */}
          <div className="flex max-w-[540px] flex-1 flex-col items-center gap-1.5">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={toggleShuffle}
                title={isShuffle ? 'Tắt phát ngẫu nhiên' : 'Bật phát ngẫu nhiên'}
                aria-label="Phát ngẫu nhiên"
                className={`relative rounded-full p-1.5 transition-colors ${
                  isShuffle ? 'text-[var(--user-accent)]' : 'text-[#B3B3B3] hover:text-white'
                }`}
              >
                <Shuffle className="h-4 w-4" />
                {isShuffle && (
                  <span
                    className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full"
                    style={{ backgroundColor: 'var(--user-accent)' }}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={prevTrack}
                title="Bài trước"
                aria-label="Bài trước"
                className="rounded-full p-1.5 text-[#B3B3B3] transition-colors hover:text-white"
              >
                <SkipBack className="h-5 w-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                title={isPlaying ? 'Tạm dừng (Space)' : 'Phát (Space)'}
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 active:scale-95"
              >
                {isBuffering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={nextTrack}
                title="Bài tiếp theo"
                aria-label="Bài tiếp theo"
                className="rounded-full p-1.5 text-[#B3B3B3] transition-colors hover:text-white"
              >
                <SkipForward className="h-5 w-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={cycleRepeat}
                title={
                  repeatMode === 'off'
                    ? 'Lặp lại: Tắt'
                    : repeatMode === 'all'
                      ? 'Lặp lại: Tất cả'
                      : 'Lặp lại: Một bài'
                }
                aria-label="Chế độ lặp lại"
                className={`relative rounded-full p-1.5 transition-colors ${
                  repeatMode !== 'off'
                    ? 'text-[var(--user-accent)]'
                    : 'text-[#B3B3B3] hover:text-white'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="h-4 w-4" />
                ) : (
                  <Repeat className="h-4 w-4" />
                )}
                {repeatMode !== 'off' && (
                  <span
                    className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full"
                    style={{ backgroundColor: 'var(--user-accent)' }}
                  />
                )}
              </button>
            </div>

            {/* Seek Bar */}
            <div className="slider-group flex w-full items-center gap-2.5">
              <span className="w-10 text-right text-[11px] font-medium tabular-nums text-[#B3B3B3]">
                {formatDuration(currentTime)}
              </span>
              <div className="relative flex flex-1 items-center">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full transition-colors"
                    style={{
                      width: `${progressPercent}%`,
                      backgroundColor: 'var(--user-accent)',
                    }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  disabled={!currentSong}
                  aria-label="Tiến trình bài hát"
                  className="music-slider absolute inset-0 h-4 w-full"
                />
              </div>
              <span className="w-10 text-[11px] font-medium tabular-nums text-[#B3B3B3]">
                {formatDuration(duration)}
              </span>
            </div>
          </div>

          {/* Right: Speed, Queue & Volume */}
          <div className="flex w-[26%] min-w-[190px] items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={cycleSpeed}
              title="Tốc độ phát (0.5x – 1.5x)"
              aria-label={`Tốc độ phát ${playbackRate}x`}
              className={`rounded-md border px-2 py-1 text-[11px] font-bold tabular-nums transition-colors ${
                playbackRate !== 1
                  ? 'border-[var(--user-accent)] text-[var(--user-accent)]'
                  : 'border-white/10 text-[#B3B3B3] hover:border-white/25 hover:text-white'
              }`}
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={() => setIsQueueOpen(!isQueueOpen)}
              title="Hàng đợi phát"
              aria-label="Hàng đợi phát"
              className={`rounded-lg p-2 transition-colors ${
                isQueueOpen
                  ? 'bg-white/10 text-[var(--user-accent)]'
                  : 'text-[#B3B3B3] hover:bg-white/10 hover:text-white'
              }`}
            >
              <ListMusic className="h-4 w-4" />
            </button>

            <div className="slider-group flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                title={isMuted ? 'Bật âm thanh' : 'Tắt tiếng'}
                aria-label="Âm lượng"
                className="text-[#B3B3B3] transition-colors hover:text-white"
              >
                <VolumeIcon className="h-4 w-4" />
              </button>
              <div className="relative flex w-20 items-center lg:w-24">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.round(effectiveVolume * 100)}%`,
                      backgroundColor: 'var(--user-accent)',
                    }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={effectiveVolume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Thanh âm lượng"
                  className="music-slider absolute inset-0 h-4 w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
