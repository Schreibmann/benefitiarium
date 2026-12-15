import { parseInstrumentId } from '@moex/domain';
import { describe, expect, it } from 'vitest';
import { createCatalogBackedInstrumentIdResolver } from './catalog-backed-instrument-id-resolver.js';
import type { FuturesCatalogCacheRepository } from './repos/futures-catalog-cache.js';
import { createMemoryFuturesCatalogCacheRepository } from './repos/futures-catalog-cache.js';
import type { InstrumentRepository } from './repos/instruments.js';

describe('createCatalogBackedInstrumentIdResolver', () => {
  it('links from catalog on first miss then returns cached id', async () => {
    const uid = '4fd27da0-f067-4372-9fc5-0578242eea73';
    const id = parseInstrumentId(uid);
    let linked = false;
    const instruments: InstrumentRepository = {
      getById: async () => null,
      findByTicker: async () => [],
      upsert: async (instrument) => instrument,
      findByProviderInstrumentId: async () => {
        if (!linked) {
          return null;
        }
        return {
          id,
          assetType: 'future',
          ticker: 'ANTperpA',
          name: 'Neo Anthropic',
          exchange: 'MOEX',
          currency: null,
          isActive: true,
        };
      },
      linkProviderId: async () => {
        linked = true;
      },
    };
    const catalog: FuturesCatalogCacheRepository = createMemoryFuturesCatalogCacheRepository();
    await catalog.replaceAll('t-invest', [
      {
        provider: 't-invest',
        providerInstrumentId: uid,
        ticker: 'ANTperpA',
        name: 'Neo Anthropic',
        classCode: 'SPBDMFUT',
        sector: 'share',
        assetTypeRaw: null,
        basicAsset: null,
        contractFamily: null,
        expirationAt: null,
        isActive: true,
        listCategory: 'share',
        syncedAt: '2026-12-15T00:00:00.000Z',
      },
    ]);

    const resolver = createCatalogBackedInstrumentIdResolver({ instruments, catalog });
    expect(await resolver.resolveInstrumentId(uid)).toBe(id);
    expect(linked).toBe(true);
    expect(await resolver.resolveInstrumentId(uid)).toBe(id);
  });
});
