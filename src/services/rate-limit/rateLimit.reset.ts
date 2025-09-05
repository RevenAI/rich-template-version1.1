import redisClient from '@/config/memory/redisConfig';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { AppError } from '@/utils/tools/appError';

export class ResetRateLimitServices {
  /**
   * Reset rate limit for a specific user/tenant combination
   * @param limiterName - Name of the rate limiter (e.g., 'api', 'auth')
   * @param tenantId - Tenant identifier
   * @param ip - User IP address (optional)
   */
  static async resetUserRateLimit(
    limiterName: string,
    tenantId: string,
    ip?: string
  ): Promise<boolean> {
    const key = this.generateKey(limiterName, tenantId, ip);
    return this.resetRateLimitByKey(key);
  }

  /**
   * Reset all rate limits for a specific tenant
   * @param tenantId - Tenant identifier
   */
  static async resetTenantRateLimits(tenantId: string): Promise<number> {
    const pattern = `*:${tenantId}:*`;
    return this.resetRateLimitsByPattern(pattern);
  }

  /**
   * Reset all rate limits (use with extreme caution)
   */
  static async resetAllRateLimits(): Promise<number> {
    return this.resetRateLimitsByPattern('rl-*');
  }

  private static async resetRateLimitByKey(fullKey: string): Promise<boolean> {
    try {
      if (!redisClient.isReady) {
        throw new Error('Redis client not ready');
      }

      const deleted = await redisClient.del(fullKey);
      simpleLogger.info('Rate limit reset', { key: fullKey, deleted });
      return deleted > 0;
    } catch (error) {
      simpleLogger.error('Failed to reset rate limit', {
        key: fullKey,
        error: error instanceof Error ? error.message : error
      });
      throw AppError.InternalServerError('Failed to reset rate limit');
    }
  }

  private static async resetRateLimitsByPattern(pattern: string): Promise<number> {
    try {
      if (!redisClient.isReady) {
        throw new Error('Redis client not ready');
      }

      let clearedCount = 0;
      let cursor = '0';

      do {
        const reply = await redisClient.scan(cursor, {
          MATCH: pattern,
          COUNT: 1000 // Scan in batches
        });

        cursor = reply.cursor;
        const keys = reply.keys;

        if (keys.length > 0) {
          const deleted = await redisClient.del(keys);
          clearedCount += deleted;
          simpleLogger.info(`Reset ${deleted} rate limit keys`, { pattern });
        }
      } while (cursor !== '0');

      return clearedCount;
    } catch (error) {
      simpleLogger.error('Failed to reset rate limits by pattern', {
        pattern,
        error: error instanceof Error ? error.message : error
      });
      throw AppError.InternalServerError('Failed to reset rate limits');
    }
  }

  private static generateKey(limiterName: string, tenantId: string, ip?: string): string {
    const prefix = `rl-${limiterName}`;
    return ip ? `${prefix}:${tenantId}:${ip}` : `${prefix}:${tenantId}:*`;
  }
}