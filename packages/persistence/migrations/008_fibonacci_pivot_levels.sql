-- Fibonacci Pivot Points durable store (ADR Phase 3).
-- Logical key: instrument + chart TF + valid_from + algorithm identity + config_hash.
-- Chart TFs include project `1m` (maps to 1D source) in addition to ADR `5m` / `1h`.

CREATE TABLE fibonacci_pivot_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  instrument_uid TEXT NOT NULL,
  chart_timeframe TEXT NOT NULL
    CHECK (chart_timeframe IN ('1m', '5m', '1h')),
  reference_timeframe TEXT NOT NULL
    CHECK (reference_timeframe IN ('1D', '1W')),

  source_period_id TEXT NOT NULL,
  source_period_start TIMESTAMPTZ NOT NULL,
  source_period_end TIMESTAMPTZ NOT NULL,

  valid_period_id TEXT NOT NULL,
  valid_from TIMESTAMPTZ NOT NULL,
  valid_to TIMESTAMPTZ NOT NULL,

  source_high NUMERIC(30, 12) NOT NULL,
  source_low NUMERIC(30, 12) NOT NULL,
  source_close NUMERIC(30, 12) NOT NULL,

  pivot NUMERIC(30, 12) NOT NULL,
  r1 NUMERIC(30, 12) NOT NULL,
  r2 NUMERIC(30, 12) NOT NULL,
  r3 NUMERIC(30, 12) NOT NULL,
  s1 NUMERIC(30, 12) NOT NULL,
  s2 NUMERIC(30, 12) NOT NULL,
  s3 NUMERIC(30, 12) NOT NULL,

  algorithm_id TEXT NOT NULL DEFAULT 'FIBONACCI_PIVOT_POINTS',
  algorithm_version TEXT NOT NULL DEFAULT '1.0.0',
  config_hash TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  source_provider TEXT NOT NULL,
  source_interval TEXT NOT NULL,
  aggregation_method TEXT NOT NULL
    CHECK (aggregation_method IN ('NATIVE', 'AGGREGATED')),
  calendar_version TEXT NULL,

  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (source_period_end > source_period_start),
  CHECK (valid_to > valid_from),
  CHECK (source_high >= source_low),
  CHECK (source_close BETWEEN source_low AND source_high),

  UNIQUE (
    instrument_uid,
    chart_timeframe,
    valid_from,
    algorithm_id,
    algorithm_version,
    config_hash
  )
);

CREATE INDEX idx_fibonacci_pivots_chart_range
  ON fibonacci_pivot_levels (
    instrument_uid,
    chart_timeframe,
    valid_from,
    valid_to
  );
