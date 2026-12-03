import type { TradeEvaluation } from '../paper/types.js';
import type { EngineMarketEvent } from '../types.js';

export type TimeRange = {
  from: number;
  to: number;
};

export type PeriodRole = 'train' | 'validation' | 'holdout';

export type WalkForwardWindow = {
  index: number;
  train: TimeRange;
  validation: TimeRange;
  holdout: TimeRange;
};

export type WalkForwardPlan = {
  history: TimeRange;
  windows: WalkForwardWindow[];
};

export type WalkForwardPlanInput = {
  historyFrom: number;
  historyTo: number;
  trainMs: number;
  validationMs: number;
  holdoutMs: number;
  /** Rolling step between windows; defaults to holdoutMs. */
  stepMs?: number;
};

function assertPositiveDuration(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a finite duration > 0`);
  }
}

function rangesOverlap(left: TimeRange, right: TimeRange): boolean {
  return left.from < right.to && right.from < left.to;
}

/**
 * Build chronological train → validation → holdout windows (no random shuffle).
 * Ranges are half-open `[from, to)`.
 */
export function buildWalkForwardPlan(input: WalkForwardPlanInput): WalkForwardPlan {
  if (!Number.isFinite(input.historyFrom) || !Number.isFinite(input.historyTo)) {
    throw new Error('historyFrom/historyTo must be finite');
  }
  if (input.historyTo <= input.historyFrom) {
    throw new Error('historyTo must be > historyFrom');
  }
  assertPositiveDuration('trainMs', input.trainMs);
  assertPositiveDuration('validationMs', input.validationMs);
  assertPositiveDuration('holdoutMs', input.holdoutMs);
  const stepMs = input.stepMs === undefined ? input.holdoutMs : input.stepMs;
  assertPositiveDuration('stepMs', stepMs);

  const windowSpan = input.trainMs + input.validationMs + input.holdoutMs;
  const history: TimeRange = { from: input.historyFrom, to: input.historyTo };
  const windows: WalkForwardWindow[] = [];

  let cursor = input.historyFrom;
  let index = 0;
  while (cursor + windowSpan <= input.historyTo) {
    const trainFrom = cursor;
    const trainTo = trainFrom + input.trainMs;
    const validationFrom = trainTo;
    const validationTo = validationFrom + input.validationMs;
    const holdoutFrom = validationTo;
    const holdoutTo = holdoutFrom + input.holdoutMs;
    const window: WalkForwardWindow = {
      index,
      train: { from: trainFrom, to: trainTo },
      validation: { from: validationFrom, to: validationTo },
      holdout: { from: holdoutFrom, to: holdoutTo },
    };
    if (
      rangesOverlap(window.train, window.validation) ||
      rangesOverlap(window.train, window.holdout) ||
      rangesOverlap(window.validation, window.holdout)
    ) {
      throw new Error('walk-forward window periods must not overlap');
    }
    windows.push(window);
    index += 1;
    cursor += stepMs;
  }

  return { history, windows };
}

export function assignPeriodRole(timestamp: number, window: WalkForwardWindow): PeriodRole | null {
  if (timestamp >= window.train.from && timestamp < window.train.to) {
    return 'train';
  }
  if (timestamp >= window.validation.from && timestamp < window.validation.to) {
    return 'validation';
  }
  if (timestamp >= window.holdout.from && timestamp < window.holdout.to) {
    return 'holdout';
  }
  return null;
}

export function filterEventsByRange(
  events: readonly EngineMarketEvent[],
  range: TimeRange,
): EngineMarketEvent[] {
  return events.filter(
    (event) => event.eventTimestamp >= range.from && event.eventTimestamp < range.to,
  );
}

export function filterEvaluationsByRange(
  evaluations: readonly TradeEvaluation[],
  range: TimeRange,
): TradeEvaluation[] {
  return evaluations.filter(
    (evaluation) => evaluation.closedAt >= range.from && evaluation.closedAt < range.to,
  );
}

/**
 * Guard: parameter selection must not use holdout trades.
 */
export function assertNoHoldoutLeak(input: {
  selectedUsing: readonly TradeEvaluation[];
  holdout: TimeRange;
}): void {
  for (const evaluation of input.selectedUsing) {
    if (evaluation.closedAt >= input.holdout.from && evaluation.closedAt < input.holdout.to) {
      throw new Error(
        `holdout leak: evaluation ${evaluation.positionId} closed inside holdout period`,
      );
    }
  }
}
