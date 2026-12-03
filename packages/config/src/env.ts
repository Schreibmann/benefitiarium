import { z } from 'zod';

const booleanFromString = z.union([z.boolean(), z.string()]).transform((value, ctx) => {
  if (typeof value === 'boolean') {
    return value;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') {
    return true;
  }
  if (normalized === 'false' || normalized === '0') {
    return false;
  }
  ctx.addIssue({
    code: 'custom',
    message: `Expected boolean string, received "${value}"`,
  });
  return z.NEVER;
});

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_TIMEZONE: z.string().min(1).default('Europe/Moscow'),
  DATABASE_URL: z.string().min(1),
  TINVEST_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  TINVEST_BASE_URL: z.string().url().default('https://sandbox-invest-public-api.tbank.ru:443'),
  /**
   * Sandbox trading/write-capable token. Use only against sandbox URL / sandbox account flows.
   * Never ship to browser or strategy workers.
   */
  TINVEST_SANDBOX_TOKEN: z.string().default(''),
  /**
   * Production (or invest-api) read-only token for catalog/history/market-data reads.
   * Must not be used for order placement.
   */
  TINVEST_READ_ONLY_TOKEN: z.string().default(''),
  /**
   * Full-access production token. Reserved for worker-execution only (later milestones).
   * Must never be loaded into web, api read paths, or strategy workers.
   */
  TINVEST_FULL_ACCESS_TOKEN: z.string().default(''),
  /** Preferred sandbox account id for SandboxService calls. */
  TINVEST_SANDBOX_ACCOUNT_ID: z.string().default(''),
  /** @deprecated Prefer TINVEST_SANDBOX_ACCOUNT_ID. Kept temporarily for older local envs. */
  TINVEST_ACCOUNT_ID: z.string().default(''),
  MOEX_ISS_BASE_URL: z.string().url().default('https://iss.moex.com/iss'),
  MOEX_ISS_AUTH_MODE: z.enum(['anonymous', 'authenticated']).default('anonymous'),
  /** AlgoPack / authenticated ISS token; required only when MOEX_ISS_AUTH_MODE=authenticated. */
  MOEX_ISS_TOKEN: z.string().default(''),
  TRADING_MODE: z
    .enum(['research', 'manual', 'paper', 'sandbox', 'live_guarded', 'live'])
    .default('research'),
  LIVE_TRADING_ENABLED: booleanFromString.default(false),
  GLOBAL_KILL_SWITCH: booleanFromString.default(true),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  /**
   * When true, API logs structured Live candle-stream analysis events
   * (subscribe/ack/candle barState). Default off to avoid per-event noise.
   */
  LIVE_CANDLE_STREAM_LOG: booleanFromString.default(false),
  /**
   * When set (e.g. http://127.0.0.1:8791), API uses worker-market-data as stream host
   * via internal HTTP/SSE instead of in-process MarketStreamHub.
   * Empty keeps the API MVP in-process hub (tests / single-process dev).
   */
  MARKET_STREAM_WORKER_URL: z.string().default(''),
  /** Listen port for worker-market-data internal hub HTTP (default 8791). */
  MARKET_STREAM_WORKER_PORT: z.coerce.number().int().positive().default(8791),
  /**
   * When set (e.g. http://127.0.0.1:8792), API proxies LiveRuntime control to worker-strategy
   * via internal HTTP instead of in-process LiveRuntime.
   * Empty keeps the API MVP in-process LiveRuntime (tests / single-process dev).
   */
  STRATEGY_WORKER_URL: z.string().default(''),
  /** Listen port for worker-strategy internal Live HTTP (default 8792). */
  STRATEGY_WORKER_PORT: z.coerce.number().int().positive().default(8792),
  /**
   * Single-operator Admin API bearer token (BL-088).
   * Empty disables admin routes (anonymous access remains impossible).
   */
  ADMIN_API_TOKEN: z.string().default(''),
  /**
   * Admin durable store selection (BL-088 wiring).
   * `auto` uses Postgres when reachable, otherwise in-memory.
   */
  SANDBOX_ADMIN_STORE: z.enum(['auto', 'memory', 'postgres']).default('auto'),
  /** Comma-separated candle intervals for worker-signals (e.g. 5m,1h). */
  SIGNALS_TIMEFRAMES: z.string().default('5m,1h'),
  /** close = waitingClose stream; intrabar = live updates. */
  SIGNALS_EVAL_MODE: z.enum(['close', 'intrabar']).default('close'),
  /** Comma-separated trigger ids enabled in worker-signals. */
  SIGNALS_TRIGGERS: z.string().default('fib_pivot_approach,fib_pivot_cross'),
  SIGNALS_APPROACH_PCT_5M: z.string().default('0.15'),
  SIGNALS_APPROACH_PCT_1H: z.string().default('0.4'),
  SIGNALS_FAVORITES_POLL_MS: z.coerce.number().int().positive().default(300_000),
  /** Telegram Bot API token for worker-notifier. Never log. */
  TELEGRAM_BOT_TOKEN: z.string().default(''),
  /** Telegram forum/supergroup chat id (e.g. -100…). Preferred over TELEGRAM_CHANNEL_ID. */
  TELEGRAM_CHAT_ID: z.string().default(''),
  /**
   * @deprecated Prefer TELEGRAM_CHAT_ID. Kept for older local envs / worker-signals.
   */
  TELEGRAM_CHANNEL_ID: z.string().default(''),
  /** Forum topic thread id for signal alerts. */
  TELEGRAM_TOPIC_ALERTS: z.string().default(''),
  /** Forum topic thread id for ops logs. */
  TELEGRAM_TOPIC_LOGS: z.string().default(''),
  /** Forum topic thread id for platform error logs. */
  TELEGRAM_TOPIC_ERRORS: z.string().default(''),
  NOTIFIER_POLL_MS: z.coerce.number().int().positive().default(2000),
  /**
   * Fibonacci pivot worker (ADR Phase 4).
   * Poll intervals are calendar-aware retries (not fixed midnight); jobs stay
   * idempotent via DB upsert uniqueness.
   */
  FIB_PIVOT_DAILY_POLL_MS: z.coerce.number().int().positive().default(900_000),
  FIB_PIVOT_WEEKLY_POLL_MS: z.coerce.number().int().positive().default(3_600_000),
  FIB_PIVOT_RECONCILE_POLL_MS: z.coerce.number().int().positive().default(21_600_000),
  FIB_PIVOT_DAILY_LOOKBACK_DAYS: z.coerce.number().int().positive().default(5),
  FIB_PIVOT_WEEKLY_LOOKBACK_DAYS: z.coerce.number().int().positive().default(28),
  FIB_PIVOT_RECONCILE_LOOKBACK_DAYS: z.coerce.number().int().positive().default(14),
  /**
   * ADR Phase 3 bounded historical backfill (`FIBONACCI_PIVOT_BACKFILL`).
   * Off by default (operator/onboarding); when enabled the worker schedules it.
   * Lookback is capped to avoid unbounded scans; work is chunked by CHUNK_DAYS.
   */
  FIB_PIVOT_BACKFILL_ENABLED: booleanFromString.default(false),
  FIB_PIVOT_BACKFILL_LOOKBACK_DAYS: z.coerce.number().int().positive().max(366).default(90),
  FIB_PIVOT_BACKFILL_CHUNK_DAYS: z.coerce.number().int().positive().max(90).default(14),
  FIB_PIVOT_BACKFILL_POLL_MS: z.coerce.number().int().positive().default(86_400_000),
  /** Optional CSV of instrument UIDs; empty → broker favorites universe. */
  FIB_PIVOT_INSTRUMENT_UIDS: z.string().default(''),
  FIB_PIVOT_MAX_RETRIES: z.coerce.number().int().nonnegative().default(3),
  FIB_PIVOT_RETRY_BASE_MS: z.coerce.number().int().positive().default(500),
});

export type AppEnv = z.infer<typeof envSchema>;

export type EnvSource = Record<string, string | undefined>;

export type TinvestTokenPurpose = 'sandbox' | 'read_only';

export function loadEnv(source: EnvSource = process.env): AppEnv {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}

/** Non-empty trimmed token or null. Never log the return value. */
export function resolveTinvestToken(env: AppEnv, purpose: TinvestTokenPurpose): string | null {
  const raw = purpose === 'sandbox' ? env.TINVEST_SANDBOX_TOKEN : env.TINVEST_READ_ONLY_TOKEN;
  const token = raw.trim();
  return token.length > 0 ? token : null;
}

export function requireTinvestToken(env: AppEnv, purpose: TinvestTokenPurpose): string {
  const token = resolveTinvestToken(env, purpose);
  if (token === null) {
    const key = purpose === 'sandbox' ? 'TINVEST_SANDBOX_TOKEN' : 'TINVEST_READ_ONLY_TOKEN';
    throw new Error(`${key} is required for this operation`);
  }
  return token;
}

/** Sandbox account id; prefers TINVEST_SANDBOX_ACCOUNT_ID over legacy TINVEST_ACCOUNT_ID. */
export function resolveTinvestSandboxAccountId(env: AppEnv): string | null {
  const primary = env.TINVEST_SANDBOX_ACCOUNT_ID.trim();
  if (primary.length > 0) {
    return primary;
  }
  const legacy = env.TINVEST_ACCOUNT_ID.trim();
  return legacy.length > 0 ? legacy : null;
}

/**
 * Prefer TELEGRAM_CHAT_ID; fall back to legacy TELEGRAM_CHANNEL_ID.
 * Bare positive digits are normalized to `-100…` (Telegram forum/supergroup form).
 */
export function resolveTelegramChatId(env: AppEnv): string | null {
  const chat = env.TELEGRAM_CHAT_ID.trim();
  if (chat.length > 0) {
    return normalizeTelegramForumChatId(chat);
  }
  const legacy = env.TELEGRAM_CHANNEL_ID.trim();
  return legacy.length > 0 ? normalizeTelegramForumChatId(legacy) : null;
}

/** Forum/supergroup chat ids are `-100…`; accept bare digits from BotFather/UI copies. */
export function normalizeTelegramForumChatId(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    return `-100${trimmed}`;
  }
  return trimmed;
}

/**
 * Parse a forum topic thread id from env. Empty → null; non-integer / non-positive → null.
 */
export function parseTelegramTopicId(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value <= 0) {
    return null;
  }
  return value;
}
