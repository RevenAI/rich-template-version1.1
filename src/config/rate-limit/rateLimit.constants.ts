
// Time constants in seconds
export const RATE_LIMIT_TIMES = {
    MINUTE: 60,
    HOUR: 60 * 60,
    DAY: 24 * 60 * 60,
    WEEK: 7 * 24 * 60 * 60,
  };
  
  // Rate limit configurations
  export const RATE_LIMIT_CONFIGS = {
    //this is the rate limit constant for the app mulit-tenant connection
    BUSINESS: {
      KEY_PREFIX: 'rl-business',
      POINTS: 300,
      DURATION: RATE_LIMIT_TIMES.MINUTE, //Per minute
      BLOCK_DURATION: 5 * RATE_LIMIT_TIMES.MINUTE, //Block for 5 minutes if exceeded
      TENANT_AWARE: true, // Different limits per business
    },

    //for the regular api endpoints
    API: {
      KEY_PREFIX: 'rl-api',
      POINTS: 1000, // 1000 requests
      DURATION: 15 * RATE_LIMIT_TIMES.MINUTE, // 15 minutes
      BLOCK_DURATION: undefined, // No blocking
      TENANT_AWARE: true,
    },

    //for the authentication endpoints
    AUTH: {
      KEY_PREFIX: 'rl-auth',
      POINTS: 20, // 20 requests
      DURATION: RATE_LIMIT_TIMES.HOUR, // 1 hour
      BLOCK_DURATION: 30 * RATE_LIMIT_TIMES.MINUTE, // Block for 30 minutes after limit
      TENANT_AWARE: true,
    },
    STRICT: {
      KEY_PREFIX: 'rl-strict',
      POINTS: 5, // 5 requests
      DURATION: RATE_LIMIT_TIMES.MINUTE, // 1 minute
      BLOCK_DURATION: undefined,
      TENANT_AWARE: true,
    },
    PUBLIC: {
      KEY_PREFIX: 'rl-public',
      POINTS: 5000, // 5000 requests
      DURATION: RATE_LIMIT_TIMES.HOUR, // 1 hour
      BLOCK_DURATION: undefined,
      TENANT_AWARE: false,
    },

    //Email config for transactionaal and bulk email services
    TRANSACTIONAL_EMAIL: {
      KEY_PREFIX: 'rl-email-tx',
      POINTS: 3, // 30 emails
      DURATION: RATE_LIMIT_TIMES.MINUTE, // per hour
      BLOCK_DURATION: RATE_LIMIT_TIMES.HOUR, // block for 1 hour if exceeded
      TENANT_AWARE: true, // different limits per tenant
    },
    BULK_EMAIL: {
      KEY_PREFIX: 'rl-email-bulk',
      POINTS: 10, // Stricter for bulk
      DURATION: RATE_LIMIT_TIMES.DAY,
      BLOCK_DURATION: RATE_LIMIT_TIMES.DAY,
      TENANT_AWARE: true, 
    },
  };
  
  // Rate limiter names (used as identifiers)
  export const RATE_LIMIT_NAMES = {
    API: 'api',
    AUTH: 'auth',
    STRICT: 'strict',
    PUBLIC: 'public',
    BUSINESS: 'business', //this is used directly in the business connection file

    //emails
    TRANSACTIONAL_EMAIL: 'transactional_email',
    BULK_EMAIL: 'email-bulk',
  };

  export const RATE_LIMIT_HEADERS = {
    LIMIT: 'X-RateLimit-Limit',
    REMAINING: 'X-RateLimit-Remaining',
    RESET: 'X-RateLimit-Reset',
    RETRY_AFTER: 'Retry-After'
  };
  