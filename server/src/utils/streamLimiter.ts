import { env } from '../config/env.js';

const activeStreamsByIp = new Map<string, number>();

export function acquireStreamSlot(ip: string): (() => void) | null {
  const limit = env.isTest ? 50 : env.MAX_CONCURRENT_STREAMS_PER_IP;
  const key = ip || 'unknown';
  const current = activeStreamsByIp.get(key) ?? 0;

  if (current >= limit) {
    return null;
  }

  activeStreamsByIp.set(key, current + 1);
  let released = false;

  return () => {
    if (released) return;
    released = true;
    const count = activeStreamsByIp.get(key) ?? 0;
    if (count <= 1) {
      activeStreamsByIp.delete(key);
    } else {
      activeStreamsByIp.set(key, count - 1);
    }
  };
}

export function getActiveStreamCount(ip: string): number {
  return activeStreamsByIp.get(ip || 'unknown') ?? 0;
}
