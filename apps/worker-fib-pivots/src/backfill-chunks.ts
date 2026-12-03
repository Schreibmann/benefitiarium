const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Split a bounded lookback window into chronological chunks (oldest → newest).
 * Never expands beyond `lookbackDays`; empty when inputs are non-positive.
 */
export function buildBackfillChunks(input: {
  lookbackDays: number;
  chunkDays: number;
  now: Date;
}): ReadonlyArray<{ from: Date; to: Date }> {
  if (input.lookbackDays <= 0 || input.chunkDays <= 0) {
    return [];
  }
  const windowEnd = input.now.getTime();
  const windowStart = windowEnd - input.lookbackDays * MS_PER_DAY;
  const chunkMs = input.chunkDays * MS_PER_DAY;
  const chunks: Array<{ from: Date; to: Date }> = [];
  let cursor = windowStart;
  while (cursor < windowEnd) {
    const next = Math.min(cursor + chunkMs, windowEnd);
    chunks.push({ from: new Date(cursor), to: new Date(next) });
    cursor = next;
  }
  return chunks;
}
