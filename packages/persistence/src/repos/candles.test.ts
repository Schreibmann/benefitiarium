import { parseInstrumentId } from '@moex/domain';
import { describe, expect, it } from 'vitest';
import { computeCandleTimeEnd, createMemoryCandleRepository, isClosedBarState } from './candles.js';

const INSTRUMENT_ID = parseInstrumentId('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');

describe('candles repository (memory / RT-04)', () => {
  it('computeCandleTimeEnd adds interval duration', () => {
    expect(computeCandleTimeEnd('2026-11-16T10:00:00.000Z', '5m')).toBe('2026-11-16T10:05:00.000Z');
    expect(computeCandleTimeEnd('2026-01-15T00:00:00.000Z', '1M')).toBe('2026-02-15T00:00:00.000Z');
  });

  it('isClosedBarState matches close_emitted / finalized / corrected', () => {
    expect(isClosedBarState('UPDATING')).toBe(false);
    expect(isClosedBarState('CLOSE_EMITTED')).toBe(true);
    expect(isClosedBarState('FINALIZED_BY_SCHEDULE')).toBe(true);
    expect(isClosedBarState('CORRECTED')).toBe(true);
  });

  it('upsert is idempotent for duplicate events (same key + hash)', async () => {
    const repo = createMemoryCandleRepository();
    const base = {
      instrumentId: INSTRUMENT_ID,
      provider: 't-invest' as const,
      intervalCode: '5m' as const,
      timeStart: '2026-11-16T10:00:00.000Z',
      timeEnd: '2026-11-16T10:05:00.000Z',
      open: '100',
      high: '101',
      low: '99',
      close: '100.5',
      volume: '12',
      volumeUnit: 'lots',
      isClosed: false,
      candleSource: 'EXCHANGE' as const,
      deliveryMode: 'LIVE_UPDATES' as const,
      barState: 'UPDATING' as const,
      revision: 1,
      eventHash: 'hash-a',
      receivedAt: '2026-11-16T10:00:01.000Z',
    };

    const first = await repo.upsert(base);
    const second = await repo.upsert(base);
    expect(second.id).toBe(first.id);
    expect(second.revision).toBe(1);

    const found = await repo.findByKey({
      instrumentId: INSTRUMENT_ID,
      provider: 't-invest',
      intervalCode: '5m',
      timeStart: '2026-11-16T10:00:00.000Z',
      candleSource: 'EXCHANGE',
    });
    expect(found?.id).toBe(first.id);
    expect(found?.close).toBe('100.5');
  });

  it('correction updates same row revision and OHLC', async () => {
    const repo = createMemoryCandleRepository();
    const key = {
      instrumentId: INSTRUMENT_ID,
      provider: 't-invest' as const,
      intervalCode: '5m' as const,
      timeStart: '2026-11-16T10:00:00.000Z',
      candleSource: 'EXCHANGE' as const,
    };

    await repo.upsert({
      ...key,
      timeEnd: '2026-11-16T10:05:00.000Z',
      open: '100',
      high: '101',
      low: '99',
      close: '100.5',
      volume: '12',
      volumeUnit: 'lots',
      isClosed: true,
      deliveryMode: 'WAITING_CLOSE',
      barState: 'CLOSE_EMITTED',
      revision: 1,
      eventHash: 'hash-a',
    });

    const corrected = await repo.upsert({
      ...key,
      timeEnd: '2026-11-16T10:05:00.000Z',
      open: '100',
      high: '102',
      low: '99',
      close: '101.5',
      volume: '15',
      volumeUnit: 'lots',
      isClosed: true,
      deliveryMode: 'WAITING_CLOSE',
      barState: 'CORRECTED',
      revision: 2,
      eventHash: 'hash-b',
    });

    expect(corrected.revision).toBe(2);
    expect(corrected.close).toBe('101.5');
    expect(corrected.barState).toBe('CORRECTED');
    expect(corrected.high).toBe('102');

    const found = await repo.findByKey(key);
    expect(found?.revision).toBe(2);
    expect(found?.eventHash).toBe('hash-b');
  });

  it('keeps EXCHANGE and WEEKEND_INCLUDED as separate upsert keys', async () => {
    const repo = createMemoryCandleRepository();
    const shared = {
      instrumentId: INSTRUMENT_ID,
      provider: 't-invest' as const,
      intervalCode: '1h' as const,
      timeStart: '2026-11-16T10:00:00.000Z',
      timeEnd: '2026-11-16T11:00:00.000Z',
      open: '1',
      high: '2',
      low: '1',
      close: '1.5',
      volume: '1',
      volumeUnit: 'lots',
      isClosed: false,
      deliveryMode: 'LIVE_UPDATES' as const,
      barState: 'UPDATING' as const,
      revision: 1,
      eventHash: 'x',
    };

    const exchange = await repo.upsert({ ...shared, candleSource: 'EXCHANGE' });
    const weekend = await repo.upsert({
      ...shared,
      candleSource: 'WEEKEND_INCLUDED',
      eventHash: 'y',
    });

    expect(exchange.id).not.toBe(weekend.id);
    expect(
      (
        await repo.findByKey({
          instrumentId: INSTRUMENT_ID,
          provider: 't-invest',
          intervalCode: '1h',
          timeStart: '2026-11-16T10:00:00.000Z',
          candleSource: 'EXCHANGE',
        })
      )?.id,
    ).toBe(exchange.id);
    expect(
      (
        await repo.findByKey({
          instrumentId: INSTRUMENT_ID,
          provider: 't-invest',
          intervalCode: '1h',
          timeStart: '2026-11-16T10:00:00.000Z',
          candleSource: 'WEEKEND_INCLUDED',
        })
      )?.id,
    ).toBe(weekend.id);
  });
});
