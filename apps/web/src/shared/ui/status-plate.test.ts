import { describe, expect, it } from 'vitest';
import { classNamesForStatusPlate, statusPlateToneFromLiveStatus } from './StatusPlate.js';

describe('statusPlateToneFromLiveStatus', () => {
  it('maps runtime statuses', () => {
    expect(statusPlateToneFromLiveStatus('RUNNING')).toBe('positive');
    expect(statusPlateToneFromLiveStatus('DEGRADED')).toBe('negative');
    expect(statusPlateToneFromLiveStatus('STARTING')).toBe('warning');
    expect(statusPlateToneFromLiveStatus('STOPPING')).toBe('warning');
    expect(statusPlateToneFromLiveStatus('STOPPED')).toBe('neutral');
  });
});

describe('StatusPlate classNames', () => {
  it('includes tone modifier', () => {
    expect(classNamesForStatusPlate('warning', undefined)).toBe(
      'ui-status-plate ui-status-plate--warning',
    );
  });
});
