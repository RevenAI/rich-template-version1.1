import { rateLimitService } from '@/services/rate-limit/rateLimit.service';
import {
  RATE_LIMIT_CONFIGS,
  RATE_LIMIT_NAMES
} from '@/config/rate-limit/rateLimit.constants';

// Initialize rate limiters
export async function configureRateLimits() {
  //config for rate-limit for the app multi-tenant connection
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.BUSINESS, {
    keyPrefix: RATE_LIMIT_CONFIGS.BUSINESS.KEY_PREFIX,
    points: RATE_LIMIT_CONFIGS.BUSINESS.POINTS,
    duration: RATE_LIMIT_CONFIGS.BUSINESS.DURATION,
    blockDuration: RATE_LIMIT_CONFIGS.BUSINESS.BLOCK_DURATION,
    tenantAware: RATE_LIMIT_CONFIGS.BUSINESS.TENANT_AWARE,
  });
  
  // Global API limits
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.API, {
    keyPrefix: RATE_LIMIT_CONFIGS.API.KEY_PREFIX,
    points: RATE_LIMIT_CONFIGS.API.POINTS,
    duration: RATE_LIMIT_CONFIGS.API.DURATION,
    blockDuration: RATE_LIMIT_CONFIGS.API.BLOCK_DURATION,
    tenantAware: RATE_LIMIT_CONFIGS.API.TENANT_AWARE,
  });

  // Authentication endpoints
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.AUTH, {
    keyPrefix: RATE_LIMIT_CONFIGS.AUTH.KEY_PREFIX,
    points: RATE_LIMIT_CONFIGS.AUTH.POINTS,
    duration: RATE_LIMIT_CONFIGS.AUTH.DURATION,
    blockDuration: RATE_LIMIT_CONFIGS.AUTH.BLOCK_DURATION,
    tenantAware: RATE_LIMIT_CONFIGS.AUTH.TENANT_AWARE,
  });

  // Strict endpoints
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.STRICT, {
    keyPrefix: RATE_LIMIT_CONFIGS.STRICT.KEY_PREFIX,
    points: RATE_LIMIT_CONFIGS.STRICT.POINTS,
    duration: RATE_LIMIT_CONFIGS.STRICT.DURATION,
    blockDuration: RATE_LIMIT_CONFIGS.STRICT.BLOCK_DURATION,
    tenantAware: RATE_LIMIT_CONFIGS.STRICT.TENANT_AWARE,
  });

  // Public API (higher limits)
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.PUBLIC, {
    keyPrefix: RATE_LIMIT_CONFIGS.PUBLIC.KEY_PREFIX,
    points: RATE_LIMIT_CONFIGS.PUBLIC.POINTS,
    duration: RATE_LIMIT_CONFIGS.PUBLIC.DURATION,
    blockDuration: RATE_LIMIT_CONFIGS.PUBLIC.BLOCK_DURATION,
    tenantAware: RATE_LIMIT_CONFIGS.PUBLIC.TENANT_AWARE,
  });
    
    // Transactional vs bulk emails
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.TRANSACTIONAL_EMAIL, {
    keyPrefix: RATE_LIMIT_CONFIGS.TRANSACTIONAL_EMAIL.KEY_PREFIX,
    points: RATE_LIMIT_CONFIGS.TRANSACTIONAL_EMAIL.POINTS,
    duration: RATE_LIMIT_CONFIGS.TRANSACTIONAL_EMAIL.DURATION,
    blockDuration: RATE_LIMIT_CONFIGS.TRANSACTIONAL_EMAIL.BLOCK_DURATION,
    tenantAware: RATE_LIMIT_CONFIGS.TRANSACTIONAL_EMAIL.TENANT_AWARE,
  });
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.BULK_EMAIL, {
    keyPrefix: RATE_LIMIT_CONFIGS.BULK_EMAIL.KEY_PREFIX,
    points: RATE_LIMIT_CONFIGS.BULK_EMAIL.POINTS,
    duration: RATE_LIMIT_CONFIGS.BULK_EMAIL.DURATION,
    blockDuration: RATE_LIMIT_CONFIGS.BULK_EMAIL.BLOCK_DURATION,
    tenantAware: RATE_LIMIT_CONFIGS.BULK_EMAIL.TENANT_AWARE,
  });
}