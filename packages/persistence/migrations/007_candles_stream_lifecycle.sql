-- RT-04: extend candles for stream upsert key + lifecycle (no stream is_complete).

ALTER TABLE candles
  ADD COLUMN IF NOT EXISTS candle_source TEXT NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS historical_provider_is_complete BOOLEAN NULL,
  ADD COLUMN IF NOT EXISTS delivery_mode TEXT NULL,
  ADD COLUMN IF NOT EXISTS bar_state TEXT NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN IF NOT EXISTS last_trade_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS event_hash TEXT;

ALTER TABLE candles
  DROP CONSTRAINT IF EXISTS candles_instrument_id_provider_interval_code_time_start_key;

ALTER TABLE candles
  DROP CONSTRAINT IF EXISTS candles_candle_source_check;

ALTER TABLE candles
  ADD CONSTRAINT candles_candle_source_check
  CHECK (candle_source IN ('EXCHANGE', 'WEEKEND_INCLUDED', 'UNSPECIFIED', 'UNKNOWN'));

ALTER TABLE candles
  DROP CONSTRAINT IF EXISTS candles_delivery_mode_check;

ALTER TABLE candles
  ADD CONSTRAINT candles_delivery_mode_check
  CHECK (
    delivery_mode IS NULL
    OR delivery_mode IN ('LIVE_UPDATES', 'WAITING_CLOSE')
  );

ALTER TABLE candles
  DROP CONSTRAINT IF EXISTS candles_bar_state_check;

ALTER TABLE candles
  ADD CONSTRAINT candles_bar_state_check
  CHECK (
    bar_state IN (
      'UPDATING',
      'CLOSE_EMITTED',
      'FINALIZED_BY_SCHEDULE',
      'CORRECTED',
      'UNKNOWN'
    )
  );

ALTER TABLE candles
  ADD CONSTRAINT candles_upsert_key
  UNIQUE (instrument_id, provider, interval_code, time_start, candle_source);

CREATE INDEX IF NOT EXISTS candles_event_hash_idx
  ON candles (instrument_id, interval_code, event_hash)
  WHERE event_hash IS NOT NULL;
