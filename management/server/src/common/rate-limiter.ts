// Small in-memory fixed-window rate limiter (no extra dependency).
// LIMITATION (documented): counters live in this process only. Per-account login lockout is DB-backed and covers that gap.
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; reset: number }>();

  constructor(public readonly windowMs: number, public readonly max: number) {
    const timer = setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.hits) if (v.reset <= now) this.hits.delete(k);
    }, Math.max(windowMs, 60000));
    timer.unref();
  }

  hit(key: string) {
    const now = Date.now();
    let h = this.hits.get(key);
    if (!h || h.reset <= now) {
      h = { count: 0, reset: now + this.windowMs };
      this.hits.set(key, h);
    }
    h.count++;
    return {
      allowed: h.count <= this.max,
      remaining: Math.max(0, this.max - h.count),
      retryAfterSec: Math.ceil((h.reset - now) / 1000),
    };
  }
}

/** Named limits used by @RateLimit('<name>'). Values are read from .env the first time each limiter is used. */
export const RATE_LIMITS: Record<string, () => { windowMs: number; max: number; message: string }> = {
  auth: () => ({ windowMs: 15 * 60 * 1000, max: Number(process.env.AUTH_RATE_MAX || 30), message: 'Too many attempts from this address. Please wait a few minutes and try again.' }),
  public: () => ({ windowMs: 60 * 1000, max: Number(process.env.PUBLIC_RATE_MAX || 120), message: 'Too many requests. Please try again later.' }),
  orders: () => ({ windowMs: 15 * 60 * 1000, max: Number(process.env.ORDER_RATE_MAX || 30), message: 'Too many order requests. Please try again in a few minutes.' }),
  automation: () => ({ windowMs: 60 * 1000, max: Number(process.env.AUTOMATION_RATE_MAX || 120), message: 'Too many automation requests. Please try again later.' }),
};

const limiters = new Map<string, RateLimiter>();
export function limiterFor(name: string): { limiter: RateLimiter; message: string } {
  const cfg = RATE_LIMITS[name]();
  let l = limiters.get(name);
  if (!l) {
    l = new RateLimiter(cfg.windowMs, cfg.max);
    limiters.set(name, l);
  }
  return { limiter: l, message: cfg.message };
}
