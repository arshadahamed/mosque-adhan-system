import type { Request, Response, NextFunction } from "express";
import { logger } from "../lib/logger.js";
import { countShared, hasSharedCounter } from "../lib/shared-counter.js";

interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix?: string;
  /** Count together with the other running copies of the API, when Upstash is set up. */
  shared?: boolean;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter({
  windowMs,
  max,
  keyPrefix = "rl",
  shared = false,
}: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();

  function countHere(key: string, now: number): Bucket {
    // Opportunistic cleanup to keep memory bounded
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    return bucket;
  }

  async function countTogether(key: string, now: number): Promise<Bucket> {
    // The window's start is part of the key, so every copy agrees when it ends
    const start = now - (now % windowMs);
    try {
      const count = await countShared(`ratelimit:${key}:${start}`, windowMs);
      return { count, resetAt: start + windowMs };
    } catch (err) {
      logger.warn("Shared rate limit unavailable, counting in this copy only:", (err as Error).message);
      return countHere(key, now);
    }
  }

  return async function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
    const now = Date.now();
    const key = `${keyPrefix}:${req.ip ?? "local"}`;
    const bucket =
      shared && hasSharedCounter() ? await countTogether(key, now) : countHere(key, now);
    const remaining = Math.max(0, max - bucket.count);
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: `Too many requests. Retry in ${retryAfterSec}s.`,
        },
      });
      return;
    }

    next();
  };
}
