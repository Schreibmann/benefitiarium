import type { InstrumentIdResolver } from './candle-stream-materializer.js';
import { ensureInstrumentsFromFuturesCatalog } from './ensure-instruments-from-catalog.js';
import type { FuturesCatalogCacheRepository } from './repos/futures-catalog-cache.js';
import type { InstrumentRepository } from './repos/instruments.js';

export type CreateCatalogBackedInstrumentIdResolverInput = {
  instruments: InstrumentRepository;
  catalog?: FuturesCatalogCacheRepository | null;
};

/**
 * Resolve T-Invest provider uid → local instrument id.
 * On miss, link from `futures_catalog_cache` when available.
 * Successful ids are cached; misses are not, so a later catalog sync can recover.
 */
export function createCatalogBackedInstrumentIdResolver(
  input: CreateCatalogBackedInstrumentIdResolverInput,
): InstrumentIdResolver {
  const cache = new Map<string, string>();

  return {
    resolveInstrumentId: async (providerInstrumentUid) => {
      const cached = cache.get(providerInstrumentUid);
      if (cached !== undefined) {
        return cached;
      }

      const linked = await input.instruments.findByProviderInstrumentId(
        't-invest',
        providerInstrumentUid,
      );
      if (linked !== null) {
        cache.set(providerInstrumentUid, linked.id);
        return linked.id;
      }

      const catalog = input.catalog;
      if (catalog === undefined || catalog === null) {
        return null;
      }
      const row = await catalog.findByProviderInstrumentId('t-invest', providerInstrumentUid);
      if (row === null) {
        return null;
      }
      await ensureInstrumentsFromFuturesCatalog(input.instruments, [row]);
      const ensured = await input.instruments.findByProviderInstrumentId(
        't-invest',
        providerInstrumentUid,
      );
      if (ensured === null) {
        return null;
      }
      cache.set(providerInstrumentUid, ensured.id);
      return ensured.id;
    },
  };
}
