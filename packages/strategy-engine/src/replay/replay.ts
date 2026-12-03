import type { TradingSignalEngineConfig } from '../config.js';
import type { SignalLifecycleEvent } from '../live/lifecycle.js';
import { sortMarketEvents } from '../live/ordering.js';
import {
  createLiveSignalProcessor,
  type LiveProcessorHooks,
  type ProcessMarketEventResult,
} from '../live/processor.js';
import { createMemoryLiveStore, type LivePersistencePorts } from '../live/store.js';
import type { PositionLifecycleEvent, TradeEvaluation } from '../paper/types.js';
import type { EngineMarketEvent } from '../types.js';

export type HistoricalReplayConfig = Pick<TradingSignalEngineConfig, 'configVersion'> & {
  algorithmVersion?: string;
};

export type HistoricalReplayInput = {
  events: readonly EngineMarketEvent[];
  hooks: LiveProcessorHooks;
  config: HistoricalReplayConfig;
  /**
   * Optional persistence ports. When omitted, an isolated in-memory store is used.
   */
  store?: LivePersistencePorts;
};

export type HistoricalReplayResult = {
  store: LivePersistencePorts;
  orderedEventIds: string[];
  results: ProcessMarketEventResult[];
  evaluations: TradeEvaluation[];
  lifecycleEvents: SignalLifecycleEvent[];
  positionEvents: PositionLifecycleEvent[];
  eventCount: number;
  processedCount: number;
  duplicateCount: number;
  quarantinedCount: number;
  datasetFrom: number | null;
  datasetTo: number | null;
};

/**
 * Replay a fixed historical event sequence through the same Live processor used online.
 * Only the event source differs; analysis/strategy/scoring/management stay shared.
 */
export async function replayHistoricalEvents(
  input: HistoricalReplayInput,
): Promise<HistoricalReplayResult> {
  const ordered = sortMarketEvents(input.events);
  const store: LivePersistencePorts = input.store ?? createMemoryLiveStore();
  const processor = createLiveSignalProcessor({
    store,
    hooks: input.hooks,
    config: {
      configVersion: input.config.configVersion,
      ...(input.config.algorithmVersion === undefined
        ? {}
        : { algorithmVersion: input.config.algorithmVersion }),
    },
  });

  const results: ProcessMarketEventResult[] = [];
  const evaluations: TradeEvaluation[] = [];
  const lifecycleEvents: SignalLifecycleEvent[] = [];
  const positionEvents: PositionLifecycleEvent[] = [];
  let processedCount = 0;
  let duplicateCount = 0;
  let quarantinedCount = 0;

  for (const event of ordered) {
    const result = await processor.processMarketEvent(event);
    results.push(result);
    if (result.status === 'duplicate') {
      duplicateCount += 1;
      continue;
    }
    if (result.status === 'quarantined') {
      quarantinedCount += 1;
      continue;
    }
    processedCount += 1;
    for (const evaluation of result.evaluations) {
      evaluations.push(evaluation);
    }
    for (const lifecycle of result.lifecycleEvents) {
      lifecycleEvents.push(lifecycle);
    }
    for (const positionEvent of result.positionEvents) {
      positionEvents.push(positionEvent);
    }
  }

  const first = ordered[0];
  const last = ordered[ordered.length - 1];

  return {
    store,
    orderedEventIds: ordered.map((event) => event.eventId),
    results,
    evaluations,
    lifecycleEvents,
    positionEvents,
    eventCount: ordered.length,
    processedCount,
    duplicateCount,
    quarantinedCount,
    datasetFrom: first === undefined ? null : first.eventTimestamp,
    datasetTo: last === undefined ? null : last.eventTimestamp,
  };
}
