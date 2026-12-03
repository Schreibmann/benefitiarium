import {
  candleIntervalSchema,
  type DecimalString,
  type InstrumentId,
  parseDecimalString,
  parseInstrumentId,
} from '@moex/domain';
import type { EngineMarketEvent } from '@moex/strategy-engine';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readFiniteNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  if (typeof value !== 'string') {
    return null;
  }
  return value;
}

/**
 * Parse a JSON-shaped market event list into engine events.
 * Invalid entries fail the whole batch with a typed error message.
 */
export function parseEngineMarketEvents(value: unknown): EngineMarketEvent[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error('events must be an array');
  }
  const events: EngineMarketEvent[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (!isRecord(item)) {
      throw new Error(`events[${index}] must be an object`);
    }
    const eventId = readString(item, 'eventId');
    const receivedAt = readFiniteNumber(item, 'receivedAt');
    const eventTimestamp = readFiniteNumber(item, 'eventTimestamp');
    const kind = readString(item, 'kind');
    if (eventId === null || receivedAt === null || eventTimestamp === null || kind === null) {
      throw new Error(`events[${index}] missing required scalar fields`);
    }
    if (kind !== 'CANDLE_UPDATE' && kind !== 'CANDLE_CLOSED' && kind !== 'CANDLE_CORRECTED') {
      throw new Error(`events[${index}].kind is invalid`);
    }
    const candleRaw = item.candle;
    if (!isRecord(candleRaw)) {
      throw new Error(`events[${index}].candle must be an object`);
    }
    const instrumentIdRaw = readString(candleRaw, 'instrumentId');
    const timeframeRaw = readString(candleRaw, 'timeframe');
    const timestamp = readFiniteNumber(candleRaw, 'timestamp');
    const closeTimestamp = readFiniteNumber(candleRaw, 'closeTimestamp');
    const openRaw = readString(candleRaw, 'open');
    const highRaw = readString(candleRaw, 'high');
    const lowRaw = readString(candleRaw, 'low');
    const closeRaw = readString(candleRaw, 'close');
    const volumeRaw = readString(candleRaw, 'volume');
    const status = readString(candleRaw, 'status');
    const revision = readFiniteNumber(candleRaw, 'revision');
    const sourceEventId = readString(candleRaw, 'sourceEventId');
    if (
      instrumentIdRaw === null ||
      timeframeRaw === null ||
      timestamp === null ||
      closeTimestamp === null ||
      openRaw === null ||
      highRaw === null ||
      lowRaw === null ||
      closeRaw === null ||
      volumeRaw === null ||
      status === null ||
      revision === null ||
      sourceEventId === null
    ) {
      throw new Error(`events[${index}].candle missing required fields`);
    }
    if (status !== 'OPEN' && status !== 'CLOSED' && status !== 'CORRECTED') {
      throw new Error(`events[${index}].candle.status is invalid`);
    }
    const timeframeParsed = candleIntervalSchema.safeParse(timeframeRaw);
    if (!timeframeParsed.success) {
      throw new Error(`events[${index}].candle.timeframe is invalid`);
    }
    let instrumentId: InstrumentId;
    let open: DecimalString;
    let high: DecimalString;
    let low: DecimalString;
    let close: DecimalString;
    let volume: DecimalString;
    try {
      instrumentId = parseInstrumentId(instrumentIdRaw);
      open = parseDecimalString(openRaw);
      high = parseDecimalString(highRaw);
      low = parseDecimalString(lowRaw);
      close = parseDecimalString(closeRaw);
      volume = parseDecimalString(volumeRaw);
    } catch (error: unknown) {
      throw new Error(
        `events[${index}].candle branded fields invalid: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    const sequence = item.sequence;
    const event: EngineMarketEvent = {
      eventId,
      receivedAt,
      eventTimestamp,
      kind,
      candle: {
        instrumentId,
        timeframe: timeframeParsed.data,
        timestamp,
        closeTimestamp,
        open,
        high,
        low,
        close,
        volume,
        status,
        revision,
        sourceEventId,
      },
      ...(typeof sequence === 'number' && Number.isFinite(sequence) ? { sequence } : {}),
    };
    events.push(event);
  }
  return events;
}
