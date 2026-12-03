/**
 * In-process per-key lock. Combined with DB unique upsert for multi-instance safety
 * (project has no distributed lock abstraction yet).
 */
export type JobLock = {
  tryAcquire: (key: string) => (() => void) | null;
  isHeld: (key: string) => boolean;
  size: () => number;
};

export function createJobLock(): JobLock {
  const held = new Set<string>();

  return {
    tryAcquire(key) {
      if (held.has(key)) {
        return null;
      }
      held.add(key);
      return () => {
        held.delete(key);
      };
    },
    isHeld(key) {
      return held.has(key);
    },
    size() {
      return held.size;
    },
  };
}
