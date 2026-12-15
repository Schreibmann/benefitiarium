import { type Instrument, parseInstrumentId } from '@moex/domain';
import type { FuturesCatalogCacheRow } from './repos/futures-catalog-cache.js';
import type { InstrumentRepository } from './repos/instruments.js';

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Upsert local `instruments` + primary `instrument_provider_ids` from futures catalog rows.
 * Candle stream persistence resolves by provider uid; without this link bars are skipped.
 */
export async function ensureInstrumentsFromFuturesCatalog(
  instruments: InstrumentRepository,
  rows: readonly FuturesCatalogCacheRow[],
): Promise<number> {
  let linked = 0;
  for (const row of rows) {
    if (!isUuid(row.providerInstrumentId)) {
      continue;
    }
    const id = parseInstrumentId(row.providerInstrumentId);
    const instrument: Instrument = {
      id,
      assetType: 'future',
      ticker: row.ticker,
      name: row.name,
      exchange: 'MOEX',
      currency: null,
      isActive: row.isActive,
    };
    await instruments.upsert(instrument);
    await instruments.linkProviderId({
      instrumentId: id,
      provider: 't-invest',
      providerInstrumentId: row.providerInstrumentId,
      engine: null,
      market: null,
      board: null,
      secid: row.ticker,
      classCode: row.classCode,
      isPrimary: true,
      raw: {
        source: 'futures_catalog_cache',
        listCategory: row.listCategory,
        sector: row.sector,
        contractFamily: row.contractFamily,
      },
    });
    linked += 1;
  }
  return linked;
}
