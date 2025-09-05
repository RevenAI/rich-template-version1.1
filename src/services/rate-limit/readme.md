# Rate Limiting Services

This document details the features and implementation of our rate limiting services, built upon the `rate-limiter-flexible` library. These services provide robust and adaptable rate limiting, crucial for protecting APIs, throttling authentication attempts, and managing email dispatch.

-----

## Key Features

Our rate limiting service is designed with flexibility and performance in mind:

  * **Flexible Storage Options**: It automatically leverages **Redis** for distributed and persistent rate limiting if a Redis client is available and ready. Otherwise, it seamlessly falls back to **in-memory storage**, suitable for single-instance deployments or as a reliable contingency.
  * **Highly Configurable Limits**: You can define precise rate limits by setting the **`points`** (maximum requests allowed) and **`duration`** (the time window in seconds) for each limiter.
  * **Intelligent Blocking Mechanism**: Optionally, a **`blockDuration`** can be specified. If a client exceeds the defined `points` within the `duration`, they will be temporarily blocked for the `blockDuration`, preventing further requests.
  * **Tenant-Aware Rate Limiting**: For multi-tenant applications, the service supports **tenant-aware** rate limiting. By default, it uses the `x-business-id` header to apply distinct rate limits to different tenants.
  * **Custom Key Generation**: Need more control over how users are identified for rate limiting? You can provide a **`customKeyGenerator`** function to define bespoke logic for generating rate limit keys based on specific request properties (e.g., user ID, API key).
  * **Pre-defined Rate Limiters**: We've included a suite of pre-configured rate limiters to cover common scenarios out-of-the-box:
      * **`global`**: A default, broad rate limit.
      * **`business`**: Tenant-specific limits for multi-tenant applications.
      * **`api`**: General API endpoint rate limits.
      * **`auth`**: Stricter limits for authentication endpoints to prevent brute-force attacks.
      * **`strict`**: Very tight limits for sensitive or resource-intensive endpoints.
      * **`public`**: Higher limits for public-facing APIs.
      * **`transactional_email`**: Limits for individual, critical email sends.
      * **`bulk_email`**: Stricter limits for mass email campaigns.
  * **Standardized HTTP Headers**: Responses automatically include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` HTTP headers, providing clear communication to clients about their rate limit status.
  * **Robust Error Handling**: When a client exceeds a rate limit, the service throws an `AppError.TooManyRequests`, which includes valuable retry information (e.g., when to retry next).

-----

## Configuration

Rate limit configurations are centralized for easy management and clarity.

### Time Constants

Standard time constants in seconds are defined to improve readability and consistency:

```typescript
export const RATE_LIMIT_TIMES = {
    MINUTE: 60,
    HOUR: 60 * 60,
    DAY: 24 * 60 * 60,
    WEEK: 7 * 24 * 60 * 60,
};
```

### Rate Limit Configurations

Each specific rate limiter's behavior is defined within `RATE_LIMIT_CONFIGS`. Here's an example for the `API` and `AUTH` limits:

```typescript
export const RATE_LIMIT_CONFIGS = {
    API: {
      KEY_PREFIX: 'rl-api',
      POINTS: 1000, // 1000 requests
      DURATION: 15 * RATE_LIMIT_TIMES.MINUTE, // 15 minutes
      BLOCK_DURATION: undefined, // No blocking for general API
      TENANT_AWARE: true, // Limits apply per tenant
    },
    AUTH: {
      KEY_PREFIX: 'rl-auth',
      POINTS: 20, // 20 requests
      DURATION: RATE_LIMIT_TIMES.HOUR, // 1 hour
      BLOCK_DURATION: 30 * RATE_LIMIT_TIMES.MINUTE, // Block for 30 minutes after limit
      TENANT_AWARE: true, // Limits apply per tenant
    },
    // ... other configurations
};
```

  * **`KEY_PREFIX`**: A unique prefix for keys stored in Redis or memory, helping organize and identify different rate limiters.
  * **`POINTS`**: The maximum number of requests (points) allowed within the specified `DURATION`.
  * **`DURATION`**: The time window in seconds during which the `POINTS` are counted.
  * **`BLOCK_DURATION`**: (Optional) If set, specifies how long (in seconds) a client will be blocked after exceeding the limit. If `undefined`, no blocking occurs, only a "Too Many Requests" error.
  * **`TENANT_AWARE`**: If `true`, the rate limit key will be prefixed with the `x-business-id` header (if present), enabling separate limits for different tenants. If `false`, the rate limit is applied globally (e.g., per IP address).

### Rate Limiter Names

These constants provide clear, type-safe identifiers for each rate limiter, used when applying the middleware:

```typescript
export const RATE_LIMIT_NAMES = {
    API: 'api',
    AUTH: 'auth',
    // ... other names
};
```

### Response Headers

The HTTP headers used to communicate rate limit status to clients are also standardized:

```typescript
export const RATE_LIMIT_HEADERS = {
    LIMIT: 'X-RateLimit-Limit',
    REMAINING: 'X-RateLimit-Remaining',
    RESET: 'X-RateLimit-Reset',
    RETRY_AFTER: 'Retry-After'
};
```

-----

## Initialization

Before using the rate limiters in your application, they must be initialized. This process registers all the pre-defined limiters with the `RateLimitService`.

The `configureRateLimits` function, typically called during your application's startup phase, handles this:

```typescript
import { rateLimitService } from '@/services/rate-limit/rateLimit.service';
import { RATE_LIMIT_CONFIGS, RATE_LIMIT_NAMES } from '@/config/rate-limit/rateLimit.constants';

export async function configureRateLimits() {
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.BUSINESS, { /* ...options */ });
  await rateLimitService.createLimiter(RATE_LIMIT_NAMES.API, { /* ...options */ });
  // ... and so on for all defined limiters
}
```

This function iterates through the `RATE_LIMIT_CONFIGS` and calls `rateLimitService.createLimiter` for each, ensuring all necessary rate limiters are set up and ready to use.

-----

## Usage Examples

### Applying Rate Limits to Express Routes

The `rateLimit` middleware is designed for seamless integration with Express routes. It takes the `limiterName` as an argument, allowing you to easily apply specific rate limit rules to different endpoints.

```typescript
import { rateLimit } from '@/middlewares/rateLimit.middleware';
import { RATE_LIMIT_NAMES } from '@/config/rate-limit/rateLimit.constants';

// Example: Applying the 'api' rate limiter to a general data endpoint
app.get('/api/data', rateLimit(RATE_LIMIT_NAMES.API), (req, res) => {
  res.send('This is your protected data.');
});

// Example: Applying the stricter 'auth' rate limiter to a login endpoint
app.post('/auth/login', rateLimit(RATE_LIMIT_NAMES.AUTH), (req, res) => {
  // Handle login logic here
});
```

When a request is made to a rate-limited endpoint, the middleware attempts to "consume" a point.

  * **If successful**: The request proceeds, and response headers (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`) are set to inform the client of their current rate limit status.
  * **If the limit is exceeded**: An `AppError.TooManyRequests` is thrown, and the response headers will include `Retry-After` to advise the client when they can try again.

### The `RateLimitService` Class

The core logic resides within the `RateLimitService`.

```typescript
// Located at: src/services/rate-limit/rateLimit.service.ts

import { RateLimiterRedis, RateLimiterMemory, RateLimiterRes } from 'rate-limiter-flexible';
import redisClient from '@/config/memory/redisConfig'; // Your Redis client
import { Request } from 'express';
import { AppError } from '@/utils/tools/appError';
import { simpleLogger } from '@/utils/helpers/simpleLogger';

export class RateLimitService {
  private limiters: Map<string, RateLimiterRedis | RateLimiterMemory> = new Map();
  private limiterOptions: Map<string, RateLimitOptions> = new Map();

  constructor() { /* ... pre-creates 'global' limiter */ }

  private getKey(req: Request, options: RateLimitOptions): string { /* ... key generation logic */ }

  async createLimiter(name: string, options: RateLimitOptions): Promise<RateLimiterRedis | RateLimiterMemory> {
    // Dynamically creates Redis or Memory limiter based on redisClient readiness
    // Stores the created limiter and its options
  }

  async consume(req: Request, limiterName: string): Promise<void> {
    // Retrieves the specified limiter and options
    // Calls limiter.consume(key)
    // On success: populates req.rateLimit and continues
    // On failure: logs warning, populates req.rateLimit (remaining: 0),
    // and throws AppError.TooManyRequests with retry info.
  }

  async getLimiter(name: string): Promise<RateLimiterRedis | RateLimiterMemory | undefined> {
    // Returns a registered limiter by name
  }
}

export const rateLimitService = new RateLimitService(); // Singleton instance
```

#### Key Methods Explained

  * **`createLimiter(name: string, options: RateLimitOptions)`**:
    This asynchronous method is responsible for instantiating and registering a new rate limiter. It intelligently determines whether to use `RateLimiterRedis` (if `redisClient` is connected) or `RateLimiterMemory` based on your setup. The `options` parameter allows for fine-tuning behavior:

      * `keyPrefix`: A unique identifier for the rate limiter's keys.
      * `points`: The maximum number of allowed requests.
      * `duration`: The time window (in seconds) for the `points`.
      * `blockDuration?`: Optional duration in seconds to block a client upon exceeding the limit.
      * `tenantAware?`: If `true`, the rate limit key will incorporate the `x-business-id` header for multi-tenancy.
      * `customKeyGenerator?`: An optional function (`(req: Request) => string`) to provide custom logic for generating the unique rate limit key for a request.

  * **`consume(req: Request, limiterName: string)`**:
    This is the core method for applying rate limits. When called by the middleware, it attempts to "consume" a point from the specified `limiterName` for the incoming `Request`.

      * **Success**: If a point is successfully consumed, it populates `req.rateLimit` with details like `limit` (total points), `remaining` points, and `reset` timestamp (when the limit resets).
      * **Failure (Rate Limit Exceeded)**: If the client has exceeded the limit, a warning is logged, `req.rateLimit` is updated (with `remaining: 0`), and an `AppError.TooManyRequests` is thrown. This error is crucial as it's caught by the middleware to set the appropriate `Retry-After` HTTP header.

-----

## Customization and Extensibility

### Defining New Rate Limiters

To introduce a new rate limiter for a specific use case, simply:

1.  Add a new configuration object to `RATE_LIMIT_CONFIGS` in your constants file.
2.  Define a new name in `RATE_LIMIT_NAMES`.
3.  Call `rateLimitService.createLimiter` with these new definitions within `configureRateLimits`.

### Advanced Key Generation

If the default IP-based or tenant-aware key generation isn't sufficient, you can implement a `customKeyGenerator` function when creating a limiter. This allows you to define rate limits based on any request property, such as a user ID, a specific API token, or a combination of factors.

```typescript
// Example: Rate limiting based on a user's ID from a JWT token
await rateLimitService.createLimiter('userUploads', {
  keyPrefix: 'rl-user-uploads',
  points: 10,
  duration: RATE_LIMIT_TIMES.HOUR,
  customKeyGenerator: (req: Request) => {
    // Assuming user ID is available on req.user.id after authentication middleware
    return `user-${req.user.id}`;
  },
});