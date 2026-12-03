import { describe, expect, it } from 'vitest';
import { createJobLock } from './job-lock.js';

describe('createJobLock', () => {
  it('acquires and releases a key', () => {
    const lock = createJobLock();
    const release = lock.tryAcquire('a');
    expect(release).not.toBeNull();
    expect(lock.isHeld('a')).toBe(true);
    expect(lock.tryAcquire('a')).toBeNull();
    release?.();
    expect(lock.isHeld('a')).toBe(false);
    expect(lock.tryAcquire('a')).not.toBeNull();
  });
});
