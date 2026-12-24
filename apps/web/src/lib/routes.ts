/** Route chunks, shared by the router and the pages that warm them up. */
export const loadRoom = () => import("../pages/Room");

/** Fetch a chunk when the browser is idle, so the next screen never waits on the network. */
export function whenIdle(fn: () => void) {
  const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
  idle(() => fn());
}
