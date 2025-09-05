import {
  RateLimiterRedis,
  RateLimiterMemory,
  IRateLimiterOptions,
  RateLimiterRes,
} from 'rate-limiter-flexible';
import redisClient from '@/config/memory/redisConfig';
import { Request } from 'express';
import { AppError } from '@/utils/tools/appError';
import { simpleLogger } from '@/utils/helpers/simpleLogger';

interface RateLimitOptions extends IRateLimiterOptions {
  keyPrefix: string;
  points: number; // Max requests
  duration: number; // Per seconds
  blockDuration?: number; // Block duration in seconds
  tenantAware?: boolean;
  customKeyGenerator?: (req: Request) => string;
}

export class RateLimitService {
  private limiters: Map<string, RateLimiterRedis | RateLimiterMemory> = new Map();
  private limiterOptions: Map<string, RateLimitOptions> = new Map(); // Save options manually

  constructor() {
    // Pre-create common limiters
    this.createLimiter('global', {
      keyPrefix: 'rl-global',
      points: 1000,
      duration: 60 * 15, //15 minutes
      tenantAware: false,
    });
  }

  private getKey(req: Request, options: RateLimitOptions): string {
    if (options.customKeyGenerator) {
      return options.customKeyGenerator(req);
    }

    const tenantId = req.headers['x-business-id'] || 'global';
    const ip = req.ip || '127.0.0.1';

    return options.tenantAware !== false
      ? `${tenantId}:${ip}`
      : ip;
  }

  async createLimiter(
    name: string,
    options: RateLimitOptions
  ): Promise<RateLimiterRedis | RateLimiterMemory> {
    const limiter = redisClient?.isReady
      ? new RateLimiterRedis({
          storeClient: redisClient,
          keyPrefix: options.keyPrefix,
          points: options.points,
          duration: options.duration,
          blockDuration: options.blockDuration,
          inMemoryBlockOnConsumed: options.points * 2, // Corrected key name
          inMemoryBlockDuration: options.blockDuration,
          insuranceLimiter: new RateLimiterMemory({
            points: options.points,
            duration: options.duration,
          }),
        })
      : new RateLimiterMemory({
          keyPrefix: options.keyPrefix,
          points: options.points,
          duration: options.duration,
        });

    this.limiters.set(name, limiter);
    this.limiterOptions.set(name, options); // Save for later key generation

    return limiter;
  }

  async consume(req: Request, limiterName: string): Promise<void> {
    const limiter = this.limiters.get(limiterName);
    const options = this.limiterOptions.get(limiterName);

    if (!limiter || !options) {
      throw new Error(`Rate limiter ${limiterName} not found or not configured`);
    }

    const key = this.getKey(req, options);

    try {
      const res: RateLimiterRes = await limiter.consume(key);

      req.rateLimit = {
        limit: res.remainingPoints + res.consumedPoints, // Fixed
        remaining: res.remainingPoints,
        reset: Math.floor(Date.now() / 1000 + res.msBeforeNext / 1000),
      };
    } catch (res: any) {
      // Too many requests
      simpleLogger.warn('Rate limit exceeded', {
        key,
        limiter: limiterName,
        points: res.consumedPoints,
      });

      req.rateLimit = {
        limit: res.consumedPoints, //Best guess fallback
        remaining: 0,
        reset: Math.floor(Date.now() / 1000 + res.msBeforeNext / 1000),
      };
     
     throw AppError.TooManyRequests(
      'Too many requests, please try again later',
      null //Optional errorCode
    ).withRetryAfter(
      res.totalPoints ?? 100, //limit fallback
      Math.floor(Date.now() / 1000 + res.msBeforeNext / 1000), //reset timestamp
      Math.ceil(res.msBeforeNext / 1000) //retry-after seconds
    );    

    }
  }

  async getLimiter(name: string): Promise<RateLimiterRedis | RateLimiterMemory | undefined> {
    return this.limiters.get(name);
  }
}

// Singleton instance
export const rateLimitService = new RateLimitService();
