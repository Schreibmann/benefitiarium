import type { CanonicalStreamCandle } from '@moex/broker-tinvest';
import {
  type CandleRepository,
  type CandleRow,
  computeCandleTimeEnd,
  isClosedBarState,
} from '@moex/persistence';

export type InstrumentIdResolver = {
  resolveInstrumentId: (providerInstrumentUid: string) => Promise<string | null>;
};

export type CandleStreamMaterializer = {
  persist: (candle: CanonicalStreamCandle) => Promise<CandleRow | null>;
};

export type CreateCandleStreamMaterializerInput = {
  candles: CandleRepository;
  instruments: InstrumentIdResolver;
  provider?: 't-invest';
  onSkip?: (reason: 'INSTRUMENT_NOT_FOUND', candle: CanonicalStreamCandle) => void;
  onError?: (error: unknown, candle: CanonicalStreamCandle) => void;
};

/**
 * Persist mapped stream candles by canonical upsert key (incl. candle_source).
 * Skips bars whose instrument uid is not linked in local instruments yet.
 */
export function createCandleStreamMaterializer(
  input: CreateCandleStreamMaterializerInput,
): CandleStreamMaterializer {
  const provider = input.provider ?? 't-invest';

  return {
    async persist(candle) {
      try {
        const instrumentId = await input.instruments.resolveInstrumentId(candle.instrumentUid);
        if (instrumentId === null) {
          input.onSkip?.('INSTRUMENT_NOT_FOUND', candle);
          return null;
        }
        return await input.candles.upsert({
          instrumentId,
          provider,
          intervalCode: candle.interval,
          timeStart: candle.timeStart,
          timeEnd: computeCandleTimeEnd(candle.timeStart, candle.interval),
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volumeLots,
          volumeUnit: 'lots',
          isClosed: isClosedBarState(candle.barState),
          candleSource: candle.candleSource,
          historicalProviderIsComplete: candle.historicalProviderIsComplete,
          deliveryMode: candle.deliveryMode,
          barState: candle.barState,
          lastTradeAt: candle.lastTradeTs,
          receivedAt: candle.receivedAt,
          revision: candle.revision,
          eventHash: candle.eventHash,
        });
      } catch (error: unknown) {
        input.onError?.(error, candle);
        return null;
      }
    },
  };
}
