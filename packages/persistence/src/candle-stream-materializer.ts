import type { CandleInterval } from '@moex/domain';
import {
  type CandleBarState,
  type CandleDeliveryMode,
  type CandleRepository,
  type CandleRow,
  type CandleSourceLabel,
  computeCandleTimeEnd,
  isClosedBarState,
} from './repos/candles.js';

/**
 * Stream candle fields required for persistence (structurally satisfied by
 * `@moex/broker-tinvest` `CanonicalStreamCandle`).
 */
export type CandleStreamPersistInput = {
  instrumentUid: string;
  interval: CandleInterval;
  timeStart: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volumeLots: string;
  deliveryMode: CandleDeliveryMode;
  barState: CandleBarState;
  candleSource: CandleSourceLabel;
  lastTradeTs: string | null;
  receivedAt: string;
  revision: number;
  eventHash: string;
  historicalProviderIsComplete: boolean | null;
};

export type InstrumentIdResolver = {
  resolveInstrumentId: (providerInstrumentUid: string) => Promise<string | null>;
};

export type CandleStreamMaterializer = {
  persist: (candle: CandleStreamPersistInput) => Promise<CandleRow | null>;
};

export type CreateCandleStreamMaterializerInput = {
  candles: CandleRepository;
  instruments: InstrumentIdResolver;
  provider?: 't-invest';
  onSkip?: (reason: 'INSTRUMENT_NOT_FOUND', candle: CandleStreamPersistInput) => void;
  onError?: (error: unknown, candle: CandleStreamPersistInput) => void;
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
