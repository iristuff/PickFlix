import { useSyncExternalStore } from "react";

/**
 * Render's free tier sleeps; the first request after a nap can take ~50 s.
 * Every API call registers here, and if any stays in flight past SLOW_MS
 * the app shows a friendly "waking up the projector" banner instead of
 * looking broken.
 */
const SLOW_MS = 3500;

let inFlight = 0;
let slow = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (slow === next) return;
  slow = next;
  listeners.forEach((l) => l());
}

export const wake = {
  track(): () => void {
    inFlight++;
    if (!timer && !slow) timer = setTimeout(() => set(true), SLOW_MS);
    let finished = false;
    return () => {
      if (finished) return;
      finished = true;
      inFlight--;
      if (inFlight <= 0) {
        inFlight = 0;
        if (timer) clearTimeout(timer);
        timer = null;
        set(false);
      }
    };
  },
};

export function isWaking(): boolean {
  return slow;
}

export function useIsWaking(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    isWaking,
  );
}
