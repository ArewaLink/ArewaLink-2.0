/**
 * ArewaLink 2.0 Sliding-Window Rate Limiter
 * Provides IP and key-based request throttling against credential abuse and brute force
 */

export interface RateLimitStatus {
  allowed: boolean;
  totalAttempts: number;
  remaining: number;
  resetTimeMs: number;
}

export interface RateLimitBucketResult {
  allowed: boolean;
  count: number;
  remaining: number;
  retryAfterMs: number;
}

export class RateLimiter {
  private attempts: Map<string, number[]> = new Map();
  private maxRequests: number;
  private windowMs: number;

  constructor(maxRequests: number = 5, windowMs: number = 60000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  public check(key: string): RateLimitStatus {
    const now = Date.now();
    const windowStart = now - this.windowMs;

    const timestamps = this.attempts.get(key) || [];
    const validTimestamps = timestamps.filter((t) => t > windowStart);

    if (validTimestamps.length >= this.maxRequests) {
      const oldest = validTimestamps[0];
      const resetTimeMs = Math.max(0, oldest + this.windowMs - now);
      this.attempts.set(key, validTimestamps);
      return {
        allowed: false,
        totalAttempts: validTimestamps.length,
        remaining: 0,
        resetTimeMs,
      };
    }

    validTimestamps.push(now);
    this.attempts.set(key, validTimestamps);

    return {
      allowed: true,
      totalAttempts: validTimestamps.length,
      remaining: this.maxRequests - validTimestamps.length,
      resetTimeMs: this.windowMs,
    };
  }

  public consume(key: string, now: number = Date.now()): RateLimitBucketResult {
    const windowStart = now - this.windowMs;
    const valid = (this.attempts.get(key) || []).filter(timestamp => timestamp > windowStart);
    const oldest = valid[0];
    if (valid.length >= this.maxRequests) {
      this.attempts.set(key, valid);
      return { allowed: false, count: valid.length, remaining: 0, retryAfterMs: Math.max(0, oldest + this.windowMs - now) };
    }
    valid.push(now);
    this.attempts.set(key, valid);
    return { allowed: true, count: valid.length, remaining: this.maxRequests - valid.length, retryAfterMs: this.windowMs };
  }

  public reset(key: string): void {
    this.attempts.delete(key);
  }

  public clearAll(): void {
    this.attempts.clear();
  }
}

// Pre-configured rate limiters
export const authEndpointLimiter = new RateLimiter(10, 60000); // 10 attempts per minute per IP
export const generalApiLimiter = new RateLimiter(120, 60000); // 120 requests per minute
