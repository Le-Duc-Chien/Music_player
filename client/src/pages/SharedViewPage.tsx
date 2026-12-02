import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ApiError, apiRequest } from '../services/api';
import type { PublicShareData, PublicShareSong } from '../types/music';
import { DEFAULT_SINGLE_COVER } from '../utils/artwork';
import { formatDuration } from '../utils/format';

interface SharedViewPageProps {
  token: string;
}

export function SharedViewPage({ token }: SharedViewPageProps) {
  const [data, setData] = useState<PublicShareData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    setErrorMsg(null);
    apiRequest<PublicShareData>(`/shares/${encodeURIComponent(token)}`, {
      skipAuthExpiredEvent: true,
    })
      .then((res) => {
        if (!mounted) return;
        setData(res);
        setActiveIndex(0);
      })
      .catch((err) => {
        if (!mounted) return;
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Liên kết chia sẻ không tồn tại, đã hết hạn hoặc bị thu hồi.'
        );
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [token]);

  const songs: PublicShareSong[] =
    data?.targetType === 'SONG' && data.song
      ? [data.song]
      : data?.playlist?.songs ?? [];

  const activeSong = songs[activeIndex] ?? null;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = isMuted ? 0 : volume;
  }, [isMuted, volume]);

  const playTrackAt = (index: number) => {
    const target = songs[index];
    if (!target || !target.streamUrl) return;
    setActiveIndex(index);
    const el = audioRef.current;
    if (!el) return;
    if (el.getAttribute('src') !== target.streamUrl) {
      el.src = target.streamUrl;
      el.load();
    }
    void el
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !activeSong?.streamUrl) return;
    if (!el.getAttribute('src')) {
      el.src = activeSong.streamUrl;
      el.load();
    }
    if (el.paused) {
      void el
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleNext = () => {
    if (songs.length <= 1) return;
    const nextIdx = (activeIndex + 1) % songs.length;
    playTrackAt(nextIdx);
  };

  const handlePrev = () => {
    if (songs.length <= 1) return;
    const prevIdx = (activeIndex - 1 + songs.length) % songs.length;
    playTrackAt(prevIdx);
  };

  return (
    <div className="flex min-h-full w-full flex-col bg-[#121212] text-white">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || activeSong?.duration || 0)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={handleNext}
      />

      {/* Minimal Header */}
      <header className="flex h-16 items-center justify-between border-b border-white/10 bg-black/80 px-5 backdrop-blur-md">
        <a href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1DB954] text-black">
            <Music className="h-5 w-5 stroke-[2.5]" />
          </span>
          <div>
            <span className="block text-sm font-extrabold text-white">My Music</span>
            <span className="block text-[10px] font-medium text-[#B3B3B3] uppercase">
              Shared Preview
            </span>
          </div>
        </a>

        <a
          href="/"
          className="rounded-full border border-white/15 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
        >
          Mở My Music
        </a>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-[#1DB954]" />
            <p className="text-xs text-[#B3B3B3]">Đang tải nội dung chia sẻ...</p>
          </div>
        ) : errorMsg || !data ? (
          <div className="rounded-2xl border border-rose-500/30 bg-[#181818] p-8 text-center">
            <AlertCircle className="mx-auto mb-3 h-11 w-11 text-rose-400" />
            <h1 className="text-lg font-bold text-white">Không thể mở liên kết chia sẻ</h1>
            <p className="mt-2 text-sm text-[#B3B3B3]">{errorMsg}</p>
            <a
              href="/"
              className="mt-5 inline-flex rounded-full bg-[#1DB954] px-5 py-2 text-xs font-bold text-black hover:bg-[#1ed760]"
            >
              Về trang chủ
            </a>
          </div>
        ) : (
          <div className="space-y-6 rounded-2xl border border-white/10 bg-[#181818] p-5 sm:p-7">
            {/* Shared Header */}
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
              <img
                src={
                  data.targetType === 'PLAYLIST'
                    ? data.playlist?.coverPath || activeSong?.coverUrl || DEFAULT_SINGLE_COVER
                    : activeSong?.coverUrl || DEFAULT_SINGLE_COVER
                }
                alt="Cover"
                className="h-40 w-40 shrink-0 rounded-xl object-cover shadow-2xl"
              />
              <div className="min-w-0 flex-1">
                <span className="inline-block rounded-full bg-[#1DB954]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#1DB954] uppercase">
                  {data.targetType === 'SONG' ? 'Bài hát được chia sẻ' : 'Playlist được chia sẻ'}
                </span>
                <h1 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
                  {data.targetType === 'SONG' ? data.song?.title : data.playlist?.name}
                </h1>
                <p className="mt-1 text-sm text-[#B3B3B3]">
                  {data.targetType === 'SONG'
                    ? data.song?.artist
                    : data.playlist?.description || `${songs.length} bài hát`}
                </p>
                <p className="mt-2 text-xs text-[#727272]">
                  Chia sẻ bởi <strong className="text-white">{data.sharedBy}</strong> · Chỉ đọc
                </p>
              </div>
            </div>

            {/* Embedded Minimal Player */}
            {activeSong && (
              <div className="space-y-3 rounded-xl border border-white/10 bg-[#121212] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">{activeSong.title}</p>
                    <p className="truncate text-xs text-[#B3B3B3]">{activeSong.artist}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {songs.length > 1 && (
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label="Bài trước"
                        className="rounded-full p-2 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
                      >
                        <SkipBack className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={togglePlay}
                      disabled={!activeSong.streamUrl}
                      aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1DB954] text-black hover:bg-[#1ed760] disabled:opacity-40"
                    >
                      {isPlaying ? (
                        <Pause className="h-5 w-5 fill-current" />
                      ) : (
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      )}
                    </button>
                    {songs.length > 1 && (
                      <button
                        type="button"
                        onClick={handleNext}
                        aria-label="Bài tiếp"
                        className="rounded-full p-2 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
                      >
                        <SkipForward className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress + Volume */}
                <div className="flex items-center gap-3">
                  <span className="w-10 text-right text-[11px] tabular-nums text-[#B3B3B3]">
                    {formatDuration(Math.floor(currentTime))}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={duration || activeSong.duration || 1}
                    value={Math.min(currentTime, duration || activeSong.duration || 1)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (audioRef.current) audioRef.current.currentTime = val;
                      setCurrentTime(val);
                    }}
                    className="h-1 flex-1 accent-[#1DB954]"
                  />
                  <span className="w-10 text-[11px] tabular-nums text-[#B3B3B3]">
                    {formatDuration(Math.floor(duration || activeSong.duration))}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className="hidden text-[#B3B3B3] hover:text-white sm:inline-flex"
                    aria-label="Âm lượng"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      setVolume(Number(e.target.value));
                      setIsMuted(false);
                    }}
                    className="hidden h-1 w-20 accent-[#1DB954] sm:block"
                  />
                </div>
              </div>
            )}

            {/* Playlist Tracks */}
            {data.targetType === 'PLAYLIST' && songs.length > 0 && (
              <div className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-[#121212]">
                {songs.map((song, idx) => {
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={song.id}
                      type="button"
                      onClick={() => playTrackAt(idx)}
                      className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#242424] ${
                        active ? 'bg-white/[0.05]' : ''
                      }`}
                    >
                      <span className="w-5 text-center text-xs tabular-nums text-[#B3B3B3]">
                        {idx + 1}
                      </span>
                      <img
                        src={song.coverUrl || DEFAULT_SINGLE_COVER}
                        alt={song.title}
                        className="h-9 w-9 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-sm font-semibold ${
                            active ? 'text-[#1DB954]' : 'text-white'
                          }`}
                        >
                          {song.title}
                        </p>
                        <p className="truncate text-xs text-[#B3B3B3]">{song.artist}</p>
                      </div>
                      <span className="text-xs tabular-nums text-[#B3B3B3]">
                        {formatDuration(song.duration)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
