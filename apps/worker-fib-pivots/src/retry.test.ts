import { describe, expect, it } from 'vitest';
import { classifyProviderError, computeBackoffMs, withRetries } from './retry.js';

describe('classifyProviderError', () => {
  it('marks timeouts and 503 as transient', () => {
    expect(classifyProviderError(new Error('request timeout'))).toBe('transient');
    expect(classifyProviderError(new Error('HTTP 503'))).toBe('transient');
    expect(classifyProviderError(new Error('RESOURCE_EXHAUSTED'))).toBe('transient');
  });

  it('marks validation errors as permanent', () => {
    expect(classifyProviderError(new Error('invalid OHLC'))).toBe('permanent');
  });
});

describe('withRetries', () => {
  it('retries transient failures then succeeds', async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const value = await withRetries(
      async () => {
        calls += 1;
        if (calls < 3) {
          throw new Error('timeout');
        }
        return 'ok';
      },
      {
        maxRetries: 3,
        baseDelayMs: 10,
        sleep: async (ms) => {
          sleeps.push(ms);
        },
        random: () => 0,
      },
    );
    expect(value).toBe('ok');
    expect(calls).toBe(3);
    expect(sleeps).toHaveLength(2);
  });

  it('does not retry permanent errors', async () => {
    let calls = 0;
    await expect(
      withRetries(
        async () => {
          calls += 1;
          throw new Error('invalid instrument');
        },
        { maxRetries: 5, baseDelayMs: 10, sleep: async () => undefined },
      ),
    ).rejects.toThrow(/invalid instrument/);
    expect(calls).toBe(1);
  });
});

describe('computeBackoffMs', () => {
  it('grows with attempt and adds jitter', () => {
    expect(computeBackoffMs({ attempt: 1, baseDelayMs: 100, random: () => 0.5 })).toBe(150);
    expect(computeBackoffMs({ attempt: 2, baseDelayMs: 100, random: () => 0 })).toBe(200);
  });
});
