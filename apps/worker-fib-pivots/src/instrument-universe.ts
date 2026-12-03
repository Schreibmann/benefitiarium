import type { FavoritesRepository } from '@moex/persistence';

/**
 * Prefer explicit UID list from config; otherwise broker/local favorites.
 */
export async function resolveInstrumentUniverse(input: {
  configuredUids: readonly string[];
  favorites: FavoritesRepository;
}): Promise<string[]> {
  if (input.configuredUids.length > 0) {
    const unique: string[] = [];
    for (const uid of input.configuredUids) {
      if (!unique.includes(uid)) {
        unique.push(uid);
      }
    }
    return unique;
  }
  const rows = await input.favorites.list();
  const unique: string[] = [];
  for (const row of rows) {
    if (!unique.includes(row.instrumentUid)) {
      unique.push(row.instrumentUid);
    }
  }
  return unique;
}
