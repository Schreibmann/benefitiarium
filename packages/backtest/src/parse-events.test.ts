import { describe, expect, it } from 'vitest';
import { parseEngineMarketEvents } from './parse-events.js';

describe('parseEngineMarketEvents', () => {
  it('returns empty for undefined', () => {
    expect(parseEngineMarketEvents(undefined)).toEqual([]);
  });

  it('parses a valid closed candle event', () => {
    const events = parseEngineMarketEvents([
      {
        eventId: 'e1',
        receivedAt: 1_000,
        eventTimestamp: 1_000,
        kind: 'CANDLE_CLOSED',
        candle: {
          instrumentId: '16161616-1616-4161-8161-161616161616',
          timeframe: '5m',
          timestamp: 1_000,
          closeTimestamp: 301_000,
          open: '100',
          high: '101',
          low: '99',
          close: '100.5',
          volume: '10',
          status: 'CLOSED',
          revision: 1,
          sourceEventId: 'src',
        },
      },
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]?.eventId).toBe('e1');
    expect(events[0]?.candle.timeframe).toBe('5m');
  });

  it('rejects invalid kind', () => {
    expect(() =>
      parseEngineMarketEvents([
        {
          eventId: 'e1',
          receivedAt: 1,
          eventTimestamp: 1,
          kind: 'NOPE',
          candle: {},
        },
      ]),
    ).toThrow(/kind is invalid/);
  });
});
