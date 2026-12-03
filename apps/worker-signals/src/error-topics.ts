import type { AppEnv } from '@moex/config';
import { parseTelegramTopicId, resolveTelegramChatId } from '@moex/config';
import {
  createTelegramTopicPublisher,
  type MarketSignalsRepository,
  type TelegramTopicPublisher,
  type TelegramTopicPublisherLogger,
} from '@moex/persistence';

export type SignalsHardFailureKind = 'stream' | 'favorites_sync' | 'trigger_eval';

export function createSignalsErrorTopics(input: {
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

function labelFor(kind: SignalsHardFailureKind): string {
  if (kind === 'stream') {
    return 'signals stream error';
  }
  if (kind === 'favorites_sync') {
    return 'signals favorites sync failed';
  }
  return 'signals trigger evaluation failed';
}

export async function publishSignalsHardFailure(input: {
  topics: TelegramTopicPublisher;
  kind: SignalsHardFailureKind;
  error: unknown;
}): Promise<void> {
  await input.topics.publishError(labelFor(input.kind), {
    service: 'worker-signals',
    message: input.error instanceof Error ? input.error.message : String(input.error),
  });
}
