import type { CanonicalStreamCandle } from '@moex/broker-tinvest';
import { parseInstrumentId } from '@moex/domain';
import { createMemoryCandleRepository } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { createCandleStreamMaterializer } from './candle-stream-materializer.js';

const INSTRUMENT_ID = parseInstrumentId('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');

function sampleCandle(overrides: Partial<CanonicalStreamCandle> = {}): CanonicalStreamCandle {
  return {
    instrumentUid: 'uid-brz5',
    interval: '5m',
    timeStart: '2026-11-16T10:00:00.000Z',
    open: '100',
    high: '101',
    low: '99',
    close: '100.5',
    volumeLots: '10',
    volumeBuyLots: null,
    volumeSellLots: null,
    deliveryMode: 'WAITING_CLOSE',
    barState: 'CLOSE_EMITTED',
    waitingClose: true,
    candleSource: 'EXCHANGE',
    lastTradeTs: '2026-11-16T10:04:59.000Z',
    figi: null,
    ticker: 'BRZ5',
    classCode: 'SPBFUT',
    receivedAt: '2026-11-16T10:05:00.100Z',
    revision: 1,
    eventHash: 'evt-1',
    historicalProviderIsComplete: null,
    ...overrides,
  };
}

describe('candle stream materializer (RT-04)', () => {
  it('upserts when instrument resolves and skips unknown uid', async () => {
    const candles = createMemoryCandleRepository();
    const known = new Map<string, string>([['uid-brz5', INSTRUMENT_ID]]);
    const skips: string[] = [];
    const materializer = createCandleStreamMaterializer({
      candles,
      instruments: {
        resolveInstrumentId: async (uid) => known.get(uid) ?? null,
      },
      onSkip: (reason, candle) => {
        skips.push(`${reason}:${candle.instrumentUid}`);
      },
    });

    const row = await materializer.persist(sampleCandle());
    expect(row?.instrumentId).toBe(INSTRUMENT_ID);
    expect(row?.isClosed).toBe(true);
    expect(row?.timeEnd).toBe('2026-11-16T10:05:00.000Z');
    expect(row?.volumeUnit).toBe('lots');

    const again = await materializer.persist(sampleCandle({ close: '100.5', eventHash: 'evt-1' }));
    expect(again?.id).toBe(row?.id);

    const corrected = await materializer.persist(
      sampleCandle({
        close: '101',
        high: '102',
        revision: 2,
        eventHash: 'evt-2',
        barState: 'CORRECTED',
      }),
    );
    expect(corrected?.id).toBe(row?.id);
    expect(corrected?.revision).toBe(2);
    expect(corrected?.close).toBe('101');

    const skipped = await materializer.persist(sampleCandle({ instrumentUid: 'missing' }));
    expect(skipped).toBeNull();
    expect(skips).toEqual(['INSTRUMENT_NOT_FOUND:missing']);
  });
});
