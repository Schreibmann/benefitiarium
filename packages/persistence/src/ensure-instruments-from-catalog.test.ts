import { parseInstrumentId } from '@moex/domain';
import { describe, expect, it } from 'vitest';
import { ensureInstrumentsFromFuturesCatalog } from './ensure-instruments-from-catalog.js';
import type { FuturesCatalogCacheRow } from './repos/futures-catalog-cache.js';
import type { InstrumentRepository } from './repos/instruments.js';

function sampleRow(uid: string, ticker: string): FuturesCatalogCacheRow {
  return {
    provider: 't-invest',
    providerInstrumentId: uid,
    ticker,
    name: `${ticker} name`,
    classCode: 'SPBFUT',
    sector: 'energy',
    assetTypeRaw: 'TYPE_FUTURES',
    basicAsset: 'BR',
    contractFamily: 'BR',
    expirationAt: '2026-11-01T00:00:00.000Z',
    isActive: true,
    listCategory: 'commodity',
    syncedAt: '2026-12-15T00:00:00.000Z',
  };
}

describe('ensureInstrumentsFromFuturesCatalog', () => {
  it('upserts instruments and primary provider links for catalog rows', async () => {
    const upserted: string[] = [];
    const linked: string[] = [];
    const instruments: InstrumentRepository = {
      getById: async () => null,
      findByTicker: async () => [],
      upsert: async (instrument) => {
        upserted.push(instrument.id);
        return instrument;
      },
      findByProviderInstrumentId: async () => null,
      linkProviderId: async (link) => {
        linked.push(link.providerInstrumentId);
      },
    };

    const uid = '4fd27da0-f067-4372-9fc5-0578242eea73';
    const count = await ensureInstrumentsFromFuturesCatalog(instruments, [
      sampleRow(uid, 'ANTperpA'),
    ]);

    expect(count).toBe(1);
    expect(upserted).toEqual([parseInstrumentId(uid)]);
    expect(linked).toEqual([uid]);
  });

  it('skips rows whose provider id is not a UUID instrument id', async () => {
    const instruments: InstrumentRepository = {
      getById: async () => null,
      findByTicker: async () => [],
      upsert: async (instrument) => instrument,
      findByProviderInstrumentId: async () => null,
      linkProviderId: async () => {
        throw new Error('should not link');
      },
    };

    const count = await ensureInstrumentsFromFuturesCatalog(instruments, [
      sampleRow('not-a-uuid', 'BAD'),
    ]);
    expect(count).toBe(0);
  });
});
