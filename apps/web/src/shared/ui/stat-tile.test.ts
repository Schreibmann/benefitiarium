import { describe, expect, it } from 'vitest';
import { classNamesForStatTile } from './StatTile.js';

describe('StatTile classNames', () => {
  it('includes tone modifier', () => {
    expect(classNamesForStatTile('positive', undefined)).toBe(
      'ui-stat-tile ui-stat-tile--positive',
    );
  });

  it('appends optional className', () => {
    expect(classNamesForStatTile('default', 'live-mode-panel__stat')).toBe(
      'ui-stat-tile ui-stat-tile--default live-mode-panel__stat',
    );
  });
});
