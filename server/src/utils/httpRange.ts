export type ParsedByteRange =
  | { kind: 'valid'; start: number; end: number; chunkSize: number }
  | { kind: 'invalid' };

/**
 * Parses a single HTTP Byte Range header per RFC 9110:
 * - bytes=0-1023   (bounded range)
 * - bytes=1024-    (open-ended range)
 * - bytes=-1024    (suffix range: last N bytes)
 *
 * Rejects multipart ranges, empty ranges, negative/out-of-bounds ranges, and empty files.
 */
export function parseSingleByteRange(rangeHeader: string, totalSize: number): ParsedByteRange {
  if (!Number.isInteger(totalSize) || totalSize <= 0) {
    return { kind: 'invalid' };
  }

  const trimmed = rangeHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) {
    return { kind: 'invalid' };
  }

  const spec = trimmed.slice(6).trim();
  // Reject empty or multipart ranges (comma-separated)
  if (!spec || spec.includes(',')) {
    return { kind: 'invalid' };
  }

  const match = /^(\d*)-(\d*)$/.exec(spec);
  if (!match) {
    return { kind: 'invalid' };
  }

  const [, startStr, endStr] = match;
  if (startStr === '' && endStr === '') {
    return { kind: 'invalid' };
  }

  let start: number;
  let end: number;

  if (startStr === '') {
    // Suffix range: bytes=-1024
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return { kind: 'invalid' };
    }
    start = Math.max(0, totalSize - suffixLength);
    end = totalSize - 1;
  } else if (endStr === '') {
    // Open-ended range: bytes=1024-
    start = Number.parseInt(startStr, 10);
    if (!Number.isFinite(start) || start < 0 || start >= totalSize) {
      return { kind: 'invalid' };
    }
    end = totalSize - 1;
  } else {
    // Bounded range: bytes=0-1023
    start = Number.parseInt(startStr, 10);
    end = Number.parseInt(endStr, 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end) {
      return { kind: 'invalid' };
    }
    if (start >= totalSize) {
      return { kind: 'invalid' };
    }
    end = Math.min(end, totalSize - 1);
  }

  return {
    kind: 'valid',
    start,
    end,
    chunkSize: end - start + 1,
  };
}
