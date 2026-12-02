export function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Shuffles upcoming queue items while keeping the currently playing song stable at index 0.
 */
export function shuffleQueueKeepingCurrent(
  queueIds: string[],
  currentSongId: string | null
): string[] {
  if (queueIds.length <= 1) return [...queueIds];
  if (!currentSongId || !queueIds.includes(currentSongId)) {
    return fisherYatesShuffle(queueIds);
  }
  const rest = queueIds.filter((id) => id !== currentSongId);
  return [currentSongId, ...fisherYatesShuffle(rest)];
}

/**
 * Inserts a song immediately after the currently playing song.
 */
export function insertPlayNext(
  queueIds: string[],
  currentSongId: string | null,
  songId: string
): string[] {
  if (songId === currentSongId) return queueIds;
  const filtered = queueIds.filter((id) => id !== songId);
  if (!currentSongId) {
    return [songId, ...filtered];
  }
  const currentIdx = filtered.indexOf(currentSongId);
  if (currentIdx === -1) {
    return [songId, ...filtered];
  }
  const next = [...filtered];
  next.splice(currentIdx + 1, 0, songId);
  return next;
}

/**
 * Moves an item within the queue from `fromIndex` to `toIndex`.
 */
export function reorderQueueIds(
  queueIds: string[],
  fromIndex: number,
  toIndex: number
): string[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queueIds.length ||
    toIndex >= queueIds.length ||
    fromIndex === toIndex
  ) {
    return queueIds;
  }
  const next = [...queueIds];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Clears all upcoming songs while keeping the currently playing song stable.
 */
export function clearUpcomingQueue(
  queueIds: string[],
  currentSongId: string | null
): string[] {
  if (!currentSongId) return [];
  return queueIds.includes(currentSongId) ? [currentSongId] : [];
}
