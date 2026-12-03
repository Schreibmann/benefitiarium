import type { AppEnv } from '@moex/config';
import { parseTelegramTopicId, resolveTelegramChatId } from '@moex/config';
import {
  createTelegramTopicPublisher,
  type MarketSignalsRepository,
  type TelegramTopicPublisher,
  type TelegramTopicPublisherLogger,
} from '@moex/persistence';
import type { JobRunSummary } from './run-jobs.js';

export function createFibPivotErrorTopics(input: {
  env: AppEnv;
  marketSignals: MarketSignalsRepository;
  logger?: TelegramTopicPublisherLogger;
}): TelegramTopicPublisher {
  return createTelegramTopicPublisher({
    marketSignals: input.marketSignals,
    chatId: resolveTelegramChatId(input.env),
    topicLogs: parseTelegramTopicId(input.env.TELEGRAM_TOPIC_LOGS),
    topicErrors: parseTelegramTopicId(input.env.TELEGRAM_TOPIC_ERRORS),
    ...(input.logger !== undefined ? { logger: input.logger } : {}),
  });
}

/** Publish job crash or non-zero failure summary to ERRORS (no-op if topics disabled). */
export async function publishFibPivotJobFailure(input: {
  topics: TelegramTopicPublisher;
  jobType: string;
  error?: unknown;
  summary?: JobRunSummary;
}): Promise<void> {
  if (input.error !== undefined) {
    await input.topics.publishError('fib pivot job crashed', {
      service: 'worker-fib-pivots',
      jobType: input.jobType,
      message: input.error instanceof Error ? input.error.message : String(input.error),
    });
    return;
  }
  const summary = input.summary;
  if (summary === undefined || summary.failed === 0) {
    return;
  }
  await input.topics.publishError('fib pivot job had instrument failures', {
    service: 'worker-fib-pivots',
    jobType: summary.jobType,
    failed: summary.failed,
    instruments: summary.instruments,
    upserted: summary.upserted,
  });
}
