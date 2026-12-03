import type { MarketDataProvider } from '@moex/contracts';
import type { Candle, InstrumentId } from '@moex/domain';
import { parseDecimalString, parseInstrumentId, parseIsoDateTime } from '@moex/domain';
import { createMemoryFibonacciPivotLevelsRepository } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { ensureFibonacciPivots } from './ensure-pivots.js';

const INSTRUMENT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function closedDay(input: {
  instrumentId: InstrumentId;
  start: string;
  end: string;
  high: string;
  low: string;
  close: string;
}): Candle {
  return {
    instrumentId: input.instrumentId,
    provider: 't-invest',
    interval: '1d',
    timeStart: parseIsoDateTime(input.start),
    timeEnd: parseIsoDateTime(input.end),
    open: parseDecimalString(input.low),
    high: parseDecimalString(input.high),
    low: parseDecimalString(input.low),
    close: parseDecimalString(input.close),
    volume: parseDecimalString('1'),
    volumeUnit: 'contracts',
    turnover: null,
    isClosed: true,
    quality: 'good',
    sourceRevision: null,
  };
}

function createMarketData(candles: Candle[]): MarketDataProvider {
  return {
    getCandles: async () => ({ items: candles }),
    getInstrumentCatalog: async () => [],
    getInstrumentSpec: async () => {
      throw new Error('unused');
    },
    getLastPrices: async () => [],
    getTrades: async () => {
      throw new Error('unused');
    },
  };
}

describe('ensureFibonacciPivots', () => {
  it('upserts new periods and is idempotent on repeat', async () => {
    const instrumentId = parseInstrumentId(INSTRUMENT);
    const candles = [
      closedDay({
        instrumentId,
        start: '2026-11-03T07:00:00.000Z',
        end: '2026-11-04T07:00:00.000Z',
        high: '110',
        low: '100',
        close: '105',
      }),
      closedDay({
        instrumentId,
        start: '2026-11-04T07:00:00.000Z',
        end: '2026-11-05T07:00:00.000Z',
        high: '120',
        low: '110',
        close: '115',
      }),
      closedDay({
        instrumentId,
        start: '2026-11-05T07:00:00.000Z',
        end: '2026-11-06T07:00:00.000Z',
        high: '125',
        low: '115',
        close: '120',
      }),
    ];
    const marketData = createMarketData(candles);
    const pivotLevels = createMemoryFibonacciPivotLevelsRepository();
    const from = new Date('2026-11-04T07:00:00.000Z');
    const to = new Date('2026-11-06T12:00:00.000Z');

    const first = await ensureFibonacciPivots({
      marketData,
      pivotLevels,
      instrumentUid: INSTRUMENT,
      chartTimeframe: '5m',
      from,
      to,
      now: () => to,
    });
    expect(first.upserted).toBeGreaterThan(0);
    expect(first.unchanged).toBe(0);

    const second = await ensureFibonacciPivots({
      marketData,
      pivotLevels,
      instrumentUid: INSTRUMENT,
      chartTimeframe: '5m',
      from,
      to,
      now: () => to,
    });
    expect(second.upserted).toBe(0);
    expect(second.unchanged).toBe(first.upserted);

    const stored = await pivotLevels.listInRange({
      instrumentUid: INSTRUMENT,
      chartTimeframe: '5m',
      from: from.toISOString(),
      to: to.toISOString(),
    });
    expect(stored.length).toBe(first.upserted);
  });

  it('re-upserts when source hash changes (correction)', async () => {
    const instrumentId = parseInstrumentId(INSTRUMENT);
    const base = [
      closedDay({
        instrumentId,
        start: '2026-11-03T07:00:00.000Z',
        end: '2026-11-04T07:00:00.000Z',
        high: '110',
        low: '100',
        close: '105',
      }),
      closedDay({
        instrumentId,
        start: '2026-11-04T07:00:00.000Z',
        end: '2026-11-05T07:00:00.000Z',
        high: '120',
        low: '110',
        close: '115',
      }),
    ];
    const pivotLevels = createMemoryFibonacciPivotLevelsRepository();
    const from = new Date('2026-11-04T07:00:00.000Z');
    const to = new Date('2026-11-05T12:00:00.000Z');

    await ensureFibonacciPivots({
      marketData: createMarketData(base),
      pivotLevels,
      instrumentUid: INSTRUMENT,
      chartTimeframe: '5m',
      from,
      to,
      now: () => to,
    });

    const corrected = [
      base[0],
      closedDay({
        instrumentId,
        start: '2026-11-04T07:00:00.000Z',
        end: '2026-11-05T07:00:00.000Z',
        high: '121',
        low: '110',
        close: '116',
      }),
    ].filter((candle): candle is Candle => candle !== undefined);

    const result = await ensureFibonacciPivots({
      marketData: createMarketData(corrected),
      pivotLevels,
      instrumentUid: INSTRUMENT,
      chartTimeframe: '5m',
      from,
      to,
      now: () => to,
    });
    expect(result.upserted).toBeGreaterThan(0);
  });
});
