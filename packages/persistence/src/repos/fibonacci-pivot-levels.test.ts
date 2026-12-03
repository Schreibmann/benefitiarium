import { describe, expect, it } from 'vitest';
import {
  createMemoryFibonacciPivotLevelsRepository,
  type FibonacciPivotLevelUpsertInput,
} from './fibonacci-pivot-levels.js';

function sampleInput(
  overrides: Partial<FibonacciPivotLevelUpsertInput> = {},
): FibonacciPivotLevelUpsertInput {
  return {
    instrumentUid: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    chartTimeframe: '5m',
    referenceTimeframe: '1D',
    sourcePeriodId: '1d:2026-11-04',
    sourcePeriodStart: '2026-11-04T07:00:00.000Z',
    sourcePeriodEnd: '2026-11-05T07:00:00.000Z',
    validPeriodId: '1d:2026-11-05',
    validFrom: '2026-11-05T07:00:00.000Z',
    validTo: '2026-11-06T07:00:00.000Z',
    sourceHigh: '120',
    sourceLow: '110',
    sourceClose: '115',
    pivot: '115',
    r1: '118.82',
    r2: '121.18',
    r3: '125',
    s1: '111.18',
    s2: '108.82',
    s3: '105',
    algorithmId: 'FIBONACCI_PIVOT_POINTS',
    algorithmVersion: '1.0.0',
    configHash: 'cfg-hash-1',
    sourceHash: 'src-hash-1',
    sourceProvider: 't-invest',
    sourceInterval: '1d',
    aggregationMethod: 'NATIVE',
    calculatedAt: '2026-11-05T08:00:00.000Z',
    ...overrides,
  };
}

describe('fibonacci_pivot_levels repository (memory)', () => {
  it('upsert is idempotent for identical logical key and source_hash', async () => {
    let nowMs = Date.parse('2026-11-05T08:00:00.000Z');
    const repo = createMemoryFibonacciPivotLevelsRepository(() => new Date(nowMs));
    const input = sampleInput();

    const first = await repo.upsert(input);
    nowMs += 60_000;
    const second = await repo.upsert(input);

    expect(second.id).toBe(first.id);
    expect(second.calculatedAt).toBe(first.calculatedAt);
    expect(second.updatedAt).toBe(first.updatedAt);
    expect(second.sourceHash).toBe('src-hash-1');

    const found = await repo.findByKey({
      instrumentUid: input.instrumentUid,
      chartTimeframe: input.chartTimeframe,
      validFrom: input.validFrom,
      algorithmId: input.algorithmId,
      algorithmVersion: input.algorithmVersion,
      configHash: input.configHash,
    });
    expect(found?.id).toBe(first.id);
    expect(found?.pivot).toBe('115');
  });

  it('updates levels and calculated_at when source_hash changes on same key', async () => {
    let nowMs = Date.parse('2026-11-05T09:00:00.000Z');
    const repo = createMemoryFibonacciPivotLevelsRepository(() => new Date(nowMs));
    const first = await repo.upsert(sampleInput());
    nowMs += 60_000;
    const corrected = await repo.upsert(
      sampleInput({
        sourceHash: 'src-hash-2',
        sourceHigh: '121',
        pivot: '115.333333333333',
        calculatedAt: '2026-11-05T09:30:00.000Z',
      }),
    );

    expect(corrected.id).toBe(first.id);
    expect(corrected.sourceHash).toBe('src-hash-2');
    expect(corrected.pivot).toBe('115.333333333333');
    expect(corrected.calculatedAt).toBe('2026-11-05T09:30:00.000Z');
    expect(corrected.updatedAt).not.toBe(first.updatedAt);
  });

  it('stores a separate row when config_hash differs', async () => {
    const repo = createMemoryFibonacciPivotLevelsRepository();
    const first = await repo.upsert(sampleInput());
    const second = await repo.upsert(
      sampleInput({
        configHash: 'cfg-hash-2',
        calculatedAt: '2026-11-05T10:00:00.000Z',
      }),
    );

    expect(second.id).not.toBe(first.id);
    expect(second.configHash).toBe('cfg-hash-2');
  });

  it('listInRange returns rows with valid_from in [from, to)', async () => {
    const repo = createMemoryFibonacciPivotLevelsRepository();
    await repo.upsert(
      sampleInput({
        validFrom: '2026-11-04T07:00:00.000Z',
        validTo: '2026-11-05T07:00:00.000Z',
        validPeriodId: '1d:2026-11-04',
      }),
    );
    await repo.upsert(
      sampleInput({
        validFrom: '2026-11-05T07:00:00.000Z',
        validTo: '2026-11-06T07:00:00.000Z',
        validPeriodId: '1d:2026-11-05',
      }),
    );
    await repo.upsert(
      sampleInput({
        validFrom: '2026-11-06T07:00:00.000Z',
        validTo: '2026-11-07T07:00:00.000Z',
        validPeriodId: '1d:2026-11-06',
      }),
    );

    const rows = await repo.listInRange({
      instrumentUid: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      chartTimeframe: '5m',
      from: '2026-11-05T07:00:00.000Z',
      to: '2026-11-06T07:00:00.000Z',
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.validPeriodId).toBe('1d:2026-11-05');
  });
});
