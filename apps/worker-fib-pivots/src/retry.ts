export type RetryClassification = 'transient' | 'permanent';

export type RetryOptions = {
  maxRetries: number;
  baseDelayMs: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  classify?: (error: unknown) => RetryClassification;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function classifyProviderError(error: unknown): RetryClassification {
  if (!(error instanceof Error)) {
    return 'permanent';
  }
  const message = error.message.toLowerCase();
  if (
    message.includes('timeout') ||
    message.includes('econnreset') ||
    message.includes('econnrefused') ||
    message.includes('socket hang up') ||
    message.includes('429') ||
    message.includes('503') ||
    message.includes('502') ||
    message.includes('temporarily') ||
    message.includes('resource_exhausted') ||
    message.includes('unavailable')
  ) {
    return 'transient';
  }
  return 'permanent';
}

export function computeBackoffMs(input: {
  attempt: number;
  baseDelayMs: number;
  random?: () => number;
}): number {
  const random = input.random ?? Math.random;
  const exp = Math.min(input.baseDelayMs * 2 ** Math.max(input.attempt - 1, 0), 60_000);
  const jitter = Math.floor(random() * input.baseDelayMs);
  return exp + jitter;
}

export async function withRetries<T>(
  operation: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const sleep = options.sleep ?? defaultSleep;
  const classify = options.classify ?? classifyProviderError;
  let attempt = 0;
  for (;;) {
    try {
      return await operation();
    } catch (error: unknown) {
      const kind = classify(error);
      if (kind === 'permanent' || attempt >= options.maxRetries) {
        throw error;
      }
      attempt += 1;
      const delayMs = computeBackoffMs({
        attempt,
        baseDelayMs: options.baseDelayMs,
        ...(options.random !== undefined ? { random: options.random } : {}),
      });
      await sleep(delayMs);
    }
  }
}
