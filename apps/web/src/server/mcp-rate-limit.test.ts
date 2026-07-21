import { describe, expect, it } from "vitest";

import { FixedWindowRateLimiter } from "./mcp-rate-limit.js";

describe("FixedWindowRateLimiter", () => {
  it("limits repeated requests for one deployment until its window expires", () => {
    const limiter = new FixedWindowRateLimiter({ limit: 2, windowMs: 60_000 });

    expect(limiter.consume("deployment-weather-r1", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("deployment-weather-r1", 1_001)).toEqual({ allowed: true });
    expect(limiter.consume("deployment-weather-r1", 1_002)).toEqual({
      allowed: false,
      retryAfterSeconds: 60,
    });
    expect(limiter.consume("deployment-weather-r1", 61_000)).toEqual({ allowed: true });
  });

  it("keeps deployment limits independent", () => {
    const limiter = new FixedWindowRateLimiter({ limit: 1, windowMs: 60_000 });

    expect(limiter.consume("deployment-a", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("deployment-b", 1_000)).toEqual({ allowed: true });
  });

  it("bounds stored deployment keys when requests use arbitrary route parameters", () => {
    const limiter = new FixedWindowRateLimiter({
      limit: 1,
      windowMs: 60_000,
      maxEntries: 1,
    });

    expect(limiter.consume("deployment-a", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("deployment-b", 1_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
  });
});
