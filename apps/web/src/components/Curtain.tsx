import { useSyncExternalStore } from "react";

/**
 * The theatre curtain shown when a host starts a room: the velvet sweeps closed over Home
 * while the room is created, then gathers open to the sides to reveal the lobby.
 * With reduced motion it never appears.
 */
type Phase = "idle" | "closing" | "closed" | "opening";

const CLOSE_MS = 420;
const OPEN_MS = 1250;

let phase: Phase = "idle";
const listeners = new Set<() => void>();
let openTimer: ReturnType<typeof setTimeout> | undefined;

function set(next: Phase) {
  phase = next;
  listeners.forEach((l) => l());
}

function reducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const curtain = {
  /** Sweep the curtain closed; resolves once it covers the screen. */
  close(): Promise<void> {
    if (reducedMotion()) return Promise.resolve();
    clearTimeout(openTimer);
    set("closing");
    return new Promise((resolve) =>
      setTimeout(() => {
        set("closed");
        resolve();
      }, CLOSE_MS),
    );
  },
  /** Gather the curtain open (no-op when it isn't closed). */
  open(delay = 200) {
    if (phase === "idle") return;
    clearTimeout(openTimer);
    openTimer = setTimeout(() => {
      set("opening");
      openTimer = setTimeout(() => set("idle"), OPEN_MS);
    }, delay);
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function Curtain() {
  const current = useSyncExternalStore(subscribe, () => phase, () => "idle" as Phase);
  if (current === "idle") return null;
  return (
    <div className="curtain" data-phase={current} aria-hidden="true">
      <div className="curtain__panel curtain__panel--start" />
      <div className="curtain__panel curtain__panel--end" />
      <div className="curtain__valance" />
      <p className="curtain__note">Setting up your room…</p>
    </div>
  );
}
