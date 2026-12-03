import type { FavoritesRepository } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { resolveInstrumentUniverse } from './instrument-universe.js';

describe('resolveInstrumentUniverse', () => {
  it('prefers configured uids over favorites', async () => {
    const favorites: FavoritesRepository = {
      list: async () => [
        {
          instrumentUid: 'fav-1',
          ticker: 'NG',
          figi: null,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      get: async () => null,
      upsert: async () => {
        throw new Error('unused');
      },
      remove: async () => false,
    };
    const uids = await resolveInstrumentUniverse({
      configuredUids: ['a', 'b', 'a'],
      favorites,
    });
    expect(uids).toEqual(['a', 'b']);
  });

  it('falls back to favorites list', async () => {
    const favorites: FavoritesRepository = {
      list: async () => [
        {
          instrumentUid: 'fav-1',
          ticker: 'NG',
          figi: null,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          instrumentUid: 'fav-1',
          ticker: 'NG',
          figi: null,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      get: async () => null,
      upsert: async () => {
        throw new Error('unused');
      },
      remove: async () => false,
    };
    const uids = await resolveInstrumentUniverse({
      configuredUids: [],
      favorites,
    });
    expect(uids).toEqual(['fav-1']);
  });
});
