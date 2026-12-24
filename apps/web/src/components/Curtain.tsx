import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

/**
 * The theatre curtain shown when a host starts a room: the velvet sweeps closed over Home
 * while the room is created, then gathers open to the sides to reveal the lobby.
 * With reduced motion it never appears.
 */
type Phase = "idle" | "closing" | "closed" | "opening";

let phase: Phase = "idle";
const listeners = new Set<() => void>();
let finishMotion: (() => void) | undefined;
let closing: Promise<void> | undefined;
let opening: Promise<void> | undefined;
let roomFallback: ReturnType<typeof setTimeout> | undefined;

function set(next: Phase) {
  phase = next;
  listeners.forEach((l) => l());
}

function reducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function play(next: "closing" | "opening") {
  return new Promise<void>((resolve) => {
    finishMotion = resolve;
    set(next);
  });
}

export const curtain = {
  /** Sweep the curtain closed; resolves once it covers the screen. */
  close(): Promise<void> {
    clearTimeout(roomFallback);
    if (reducedMotion()) return Promise.resolve();
    return (closing ??= (opening ?? Promise.resolve())
      .then(async () => {
        if (phase === "closed") return;
        await play("closing");
        set("closed");
      })
      .finally(() => { closing = undefined; }));
  },
  /** Fail open if navigation does not reach the lobby, e.g. if the route chunk fails. */
  waitForRoom() {
    if (phase !== "closed") return;
    clearTimeout(roomFallback);
    roomFallback = setTimeout(() => void curtain.open(), 1000);
  },
  /** Reveal the new scene without interrupting an in-progress close. */
  async open() {
    clearTimeout(roomFallback);
    await closing;
    if (phase === "idle") return;
    return (opening ??= play("opening")
      .then(() => set("idle"))
      .finally(() => { opening = undefined; }));
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function Curtain() {
  const current = useSyncExternalStore(subscribe, () => phase, () => "idle" as Phase);
  const stage = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (current !== "closing" && current !== "opening") return;
    const finish = finishMotion;
    let active = true;
    // Let the last piece of fabric finish, including when media preferences cancel it.
    const animations = stage.current?.getAnimations?.({ subtree: true }) ?? [];
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (active && finishMotion === finish) {
        finishMotion = undefined;
        finish?.();
      }
    });
    return () => { active = false; };
  }, [current]);

  if (current === "idle") return null;
  return (
    <div ref={stage} className="curtain" data-phase={current} aria-hidden="true">
      <div className="curtain__wing">
        <div className="curtain__drape" />
      </div>
      <div className="curtain__wing curtain__wing--end">
        <div className="curtain__drape" />
      </div>
      <div className="curtain__valance" />
      <p className="curtain__note">Setting up your room…</p>
    </div>
  );
}
