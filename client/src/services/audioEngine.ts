import type { AudioFormat } from '../types/music';

const FORMAT_MIME_CANDIDATES: Record<AudioFormat, string[]> = {
  MP3: ['audio/mpeg'],
  WAV: ['audio/wav; codecs="1"', 'audio/wav'],
  FLAC: ['audio/flac', 'audio/x-flac'],
  M4A: ['audio/mp4; codecs="mp4a.40.2"', 'audio/mp4', 'audio/x-m4a'],
};

/**
 * Singleton HTML5 Audio engine shared across the entire React application.
 * Survives component re-renders and route transitions without recreating HTMLAudioElement.
 */
class AudioEngine {
  private audio: HTMLAudioElement | null = null;
  private currentSrc: string | null = null;

  public getElement(): HTMLAudioElement {
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = 'metadata';
    }
    return this.audio;
  }

  public getCurrentSrc(): string | null {
    return this.currentSrc;
  }

  public canPlayFormat(format: AudioFormat): CanPlayTypeResult {
    const el = this.getElement();
    const mimes = FORMAT_MIME_CANDIDATES[format] ?? [];
    for (const mime of mimes) {
      const support = el.canPlayType(mime);
      if (support === 'probably') return 'probably';
      if (support === 'maybe') return 'maybe';
    }
    return '';
  }

  public loadSource(url: string): void {
    const el = this.getElement();
    if (this.currentSrc === url) return;
    this.currentSrc = url;
    el.src = url;
    el.load();
  }

  public async play(): Promise<void> {
    const el = this.getElement();
    await el.play();
  }

  public pause(): void {
    const el = this.getElement();
    el.pause();
  }

  public stop(): void {
    const el = this.getElement();
    el.pause();
    el.removeAttribute('src');
    el.load();
    this.currentSrc = null;
  }

  public seek(seconds: number): void {
    const el = this.getElement();
    if (!Number.isFinite(seconds) || seconds < 0) return;
    const max = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : seconds;
    el.currentTime = Math.min(seconds, max);
  }

  public setVolume(volume: number): void {
    const el = this.getElement();
    el.volume = Math.max(0, Math.min(1, volume));
  }

  public setMuted(muted: boolean): void {
    const el = this.getElement();
    el.muted = muted;
  }

  public setPlaybackRate(rate: number): void {
    const el = this.getElement();
    el.playbackRate = rate;
  }
}

export const audioEngine = new AudioEngine();
