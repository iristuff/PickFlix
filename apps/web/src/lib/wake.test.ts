import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// wake.ts keeps module state, so each test imports a fresh copy.
async function fresh() {
  vi.resetModules();
  return import("./wake");
}

describe("wake", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("flags a request still pending after 3.5 s, and clears when it finishes", async () => {
    const { wake, isWaking } = await fresh();
    const done = wake.track();
    vi.advanceTimersByTime(3000);
    expect(isWaking()).toBe(false);
    vi.advanceTimersByTime(600);
    expect(isWaking()).toBe(true);
    done();
    expect(isWaking()).toBe(false);
  });

  it("never flags quick requests", async () => {
    const { wake, isWaking } = await fresh();
    const done = wake.track();
    vi.advanceTimersByTime(1000);
    done();
    vi.advanceTimersByTime(10_000);
    expect(isWaking()).toBe(false);
  });

  it("waits for every request and ignores a second finish", async () => {
    const { wake, isWaking } = await fresh();
    const a = wake.track();
    const b = wake.track();
    vi.advanceTimersByTime(4000);
    expect(isWaking()).toBe(true);
    a();
    a();
    expect(isWaking()).toBe(true);
    b();
    expect(isWaking()).toBe(false);
  });
});
