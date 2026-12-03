import type { LiveProcessorHooks } from '@moex/strategy-engine';

const EMPTY_DECISION = {
  setups: [] as const,
  signals: [] as const,
};

/**
 * Processor hooks that emit no setups/signals — useful for pipeline smoke runs
 * and empty-dataset reports until strategy registries are wired.
 */
export function createNoopProcessorHooks(): LiveProcessorHooks {
  return {
    evaluateLive: () => EMPTY_DECISION,
    evaluateConfirmed: () => EMPTY_DECISION,
  };
}

export type BacktestHookProfile = 'noop';

export function resolveHookProfile(profile: BacktestHookProfile): LiveProcessorHooks {
  switch (profile) {
    case 'noop':
      return createNoopProcessorHooks();
  }
}
