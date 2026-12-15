import { describe, expect, it } from 'vitest';
import { clampProgressPercent, classNamesForProgress } from './Progress.js';

describe('clampProgressPercent', () => {
  it('returns null for missing values', () => {
    expect(clampProgressPercent(null, 0, 100)).toBeNull();
    expect(clampProgressPercent(undefined, 0, 100)).toBeNull();
  });

  it('clamps into the range as a percent', () => {
    expect(clampProgressPercent(150, 0, 100)).toBe(100);
    expect(clampProgressPercent(-10, 0, 100)).toBe(0);
    expect(clampProgressPercent(42, 0, 100)).toBe(42);
  });

  it('handles inverted ranges safely', () => {
    expect(clampProgressPercent(5, 10, 10)).toBe(0);
  });
});

describe('classNamesForProgress', () => {
  it('adds boxed modifier', () => {
    expect(classNamesForProgress('brand', true, undefined)).toBe(
      'ui-progress ui-progress--brand ui-progress--boxed',
    );
  });
});
