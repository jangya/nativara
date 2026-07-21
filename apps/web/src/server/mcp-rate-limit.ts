export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds?: number;
}

interface FixedWindowRateLimiterOptions {
  limit: number;
  windowMs: number;
  maxEntries?: number;
}

interface WindowState {
  startedAt: number;
  requests: number;
}

export class FixedWindowRateLimiter {
  private readonly windows = new Map<string, WindowState>();

  public constructor(private readonly options: FixedWindowRateLimiterOptions) {
    if (!Number.isInteger(options.limit) || options.limit < 1) {
      throw new Error("Rate-limit request count must be a positive integer.");
    }
    if (!Number.isInteger(options.windowMs) || options.windowMs < 1) {
      throw new Error("Rate-limit window must be a positive integer.");
    }
    if (
      options.maxEntries !== undefined &&
      (!Number.isInteger(options.maxEntries) || options.maxEntries < 1)
    ) {
      throw new Error("Rate-limit entry limit must be a positive integer.");
    }
  }

  public consume(key: string, now = Date.now()): RateLimitDecision {
    for (const [windowKey, state] of this.windows) {
      if (now - state.startedAt >= this.options.windowMs) {
        this.windows.delete(windowKey);
      }
    }

    const existing = this.windows.get(key);
    if (
      existing === undefined &&
      this.windows.size >= (this.options.maxEntries ?? 1_000)
    ) {
      return { allowed: false, retryAfterSeconds: 1 };
    }
    const state =
      existing === undefined
        ? { startedAt: now, requests: 0 }
        : existing;

    if (state.requests >= this.options.limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((state.startedAt + this.options.windowMs - now) / 1_000),
        ),
      };
    }

    state.requests += 1;
    this.windows.set(key, state);
    return { allowed: true };
  }
}
