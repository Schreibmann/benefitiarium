import { loadEnv } from '@moex/config';
import { describe, expect, it } from 'vitest';
import { parseFibPivotWorkerConfig } from './parse-config.js';

describe('parseFibPivotWorkerConfig', () => {
  it('parses CSV instrument uids and lookbacks', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
      FIB_PIVOT_INSTRUMENT_UIDS: ' uid-1 , uid-2,uid-1 ',
      FIB_PIVOT_DAILY_LOOKBACK_DAYS: '7',
    });
    const config = parseFibPivotWorkerConfig(env);
    expect(config.instrumentUids).toEqual(['uid-1', 'uid-2', 'uid-1']);
    expect(config.dailyLookbackDays).toBe(7);
    expect(config.dailyPollMs).toBe(900_000);
  });
});
