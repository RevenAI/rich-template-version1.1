import { configureRateLimits } from '@/config/rate-limit/rateLimitConfig';
import redisWrapper from '@/config/memory/redisConfig';
import { __debug } from '@/config/others/debuggingConfig';
import { isProdMode } from '@/config/appConfig';

/**
 * Initializes Redis connection and configures rate limiting systems.
 * 
 * This function handles the critical initialization sequence for Redis-dependent systems,
 * including rate limiting configuration. It provides robust error handling and different
 * behavior between development and production environments.
 * 
 * @async
 * @function initializeRedisWithRateLimiter
 * @returns {Promise<void>} Resolves when initialization is complete or fails
 * 
 * @throws {Error} When Redis connection cannot be established
 * 
 * @example
 * // Basic usage in your application startup
 * import { initializeRedisWithRateLimiter } from '@/config/initialization/redisInitializer';
 * 
 * // During application startup
 * await initializeRedisWithRateLimiter()
 *   .then(() => console.log('Redis and rate limiting initialized'))
 *   .catch(err => console.error('Initialization failed:', err));
 * 
 * @example
 * // With custom timeout
 * await initializeRedisWithRateLimiter(10000); // 10 second timeout
 * 
 * @property {number} [timeout=8000] - Timeout in milliseconds for Redis readiness check
 * @property {boolean} [exitOnFailure=true] - Whether to exit process on failure in production
 * 
 * @description
 * The function performs the following operations:
 * 1. Checks Redis connection status with timeout
 * 2. Configures rate limits if Redis is available
 * 3. Handles errors appropriately based on environment
 * 4. Provides detailed debug logging
 * 
 * In production environment, the process will exit if initialization fails.
 * In development, the error will be logged but the application will continue.
 */
export const initializeRedisWithRateLimiter = async (
  timeout = 8000,
  exitOnFailure = true
): Promise<void> => {
  try {
    __debug('Starting Redis and rate limiter initialization...');
    
    const redisReady = await redisWrapper.isReady(timeout);
    
    if (!redisReady) {
      throw new Error('Redis connection could not be established within timeout period');
    }

    __debug('Redis connection verified - configuring rate limits...');
    await configureRateLimits();
    __debug('Rate limiting system successfully initialized');

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown initialization error';
    
    __debug({
      context: 'redis-rate-limiter-init',
      message: 'Failed to initialize Redis-dependent systems',
      error: errorMessage,
      stack: error instanceof Error ? error.stack : undefined,
      environment: isProdMode ? 'production' : 'development'
    });

    if (isProdMode && exitOnFailure) {
      __debug('Critical initialization failure - exiting process');
      process.exit(1);
    }

    // Re-throw to allow calling code to handle if needed
    throw error;
  }
};

/**
 * Health check for Redis and rate limiting systems
 * 
 * @async
 * @function checkRedisRateLimiterHealth
 * @returns {Promise<{
 *   redis: boolean;
 *   rateLimiterConfigured: boolean;
 *   status: 'healthy' | 'degraded' | 'unavailable';
 *   details: string;
 * }>} Health check status object
 */
export const checkRedisRateLimiterHealth = async () => {
  try {
    const redisReady = await redisWrapper.isReady(2000); // Quick health check
    return {
      redis: redisReady,
      rateLimiterConfigured: redisReady, // Assuming rate limiter is configured if Redis is ready
      status: redisReady ? 'healthy' : 'degraded',
      details: redisReady 
        ? 'Redis and rate limiting systems operational'
        : 'Redis connection issues detected'
    };
  } catch (error) {
    return {
      redis: false,
      rateLimiterConfigured: false,
      status: 'unavailable',
      details: error instanceof Error ? error.message : 'Health check failed'
    };
  }
};