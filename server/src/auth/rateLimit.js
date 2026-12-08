/**
 * In-memory limiter for failed sign-in attempts, keyed by "ip|email".
 * After `max` failures inside `windowMs`, further attempts are refused until the window ends.
 * A successful sign-in clears the counter.
 *
 * Kept in memory on purpose: the app runs as a single instance, so a shared store (Redis)
 * would add a service for no benefit. Counters reset when the server restarts.
 */
export function createLoginRateLimiter({ max = 10, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
  /** @type {Map<string, { failures: number, resetAt: number }>} */
  const entries = new Map();

  function sweepExpired() {
    const t = now();
    for (const [key, entry] of entries) if (entry.resetAt <= t) entries.delete(key);
  }

  return {
    /** @returns {{ limited: boolean, retryAfterSeconds?: number }} */
    check(key) {
      const entry = entries.get(key);
      const t = now();
      if (!entry || entry.resetAt <= t || entry.failures < max) return { limited: false };
      return { limited: true, retryAfterSeconds: Math.ceil((entry.resetAt - t) / 1000) };
    },

    recordFailure(key) {
      const t = now();
      const entry = entries.get(key);
      if (!entry || entry.resetAt <= t) entries.set(key, { failures: 1, resetAt: t + windowMs });
      else entry.failures += 1;
      if (entries.size > 10_000) sweepExpired(); // bound memory use
    },

    reset(key) {
      entries.delete(key);
    },
  };
}
