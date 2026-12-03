import { describe, expect, it } from 'vitest';
import { buildBackfillChunks } from './backfill-chunks.js';

describe('buildBackfillChunks', () => {
  it('splits lookback into chronological bounded chunks', () => {
    const now = new Date('2026-11-06T12:00:00.000Z');
    const chunks = buildBackfillChunks({
      lookbackDays: 30,
      chunkDays: 14,
      now,
    });
    expect(chunks).toHaveLength(3);
    expect(chunks[0]?.from.toISOString()).toBe('2026-10-07T12:00:00.000Z');
    expect(chunks[0]?.to.toISOString()).toBe('2026-10-21T12:00:00.000Z');
    expect(chunks[1]?.from.toISOString()).toBe('2026-10-21T12:00:00.000Z');
    expect(chunks[1]?.to.toISOString()).toBe('2026-11-04T12:00:00.000Z');
    expect(chunks[2]?.from.toISOString()).toBe('2026-11-04T12:00:00.000Z');
    expect(chunks[2]?.to.toISOString()).toBe('2026-11-06T12:00:00.000Z');
    expect(chunks[2]?.to.getTime()).toBe(now.getTime());
  });

  it('returns a single chunk when chunkDays covers lookback', () => {
    const now = new Date('2026-11-06T12:00:00.000Z');
    const chunks = buildBackfillChunks({
      lookbackDays: 10,
      chunkDays: 10,
      now,
    });
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.from.toISOString()).toBe('2026-10-27T12:00:00.000Z');
    expect(chunks[0]?.to.toISOString()).toBe('2026-11-06T12:00:00.000Z');
  });

  it('returns empty for non-positive bounds', () => {
    const now = new Date('2026-11-06T12:00:00.000Z');
    expect(buildBackfillChunks({ lookbackDays: 0, chunkDays: 7, now })).toEqual([]);
    expect(buildBackfillChunks({ lookbackDays: 7, chunkDays: 0, now })).toEqual([]);
  });
});
