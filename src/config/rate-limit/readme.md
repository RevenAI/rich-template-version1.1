# Comprehensive Rate Limiting Documentation

## Table of Contents
1. [Introduction](#introduction)
2. [Core Concepts](#core-concepts)
3. [Implementation Details](#implementation-details)
4. [Configuration Options](#configuration-options)
5. [Usage Examples](#usage-examples)
6. [Advanced Scenarios](#advanced-scenarios)
7. [Monitoring & Troubleshooting](#monitoring--troubleshooting)
8. [Best Practices](#best-practices)
9. [FAQ](#faq)

## Introduction

Rate limiting is a critical component of any production-grade application that:

- Protects against brute force attacks
- Prevents resource starvation
- Ensures fair usage among tenants
- Maintains API stability under load

The App (PiCliq) implementation of Rate Limit uses `rate-limiter-flexible` with Redis backend, providing:

✅ Distributed rate limiting across the infrastructure  
✅ Multi-tenant awareness  
✅ Multiple limit strategies  
✅ Graceful degradation  
✅ Comprehensive monitoring headers  

## Core Concepts

### Rate Limiting Strategies

1. **Fixed Window**:  
   Counts requests in fixed time windows (e.g., 100 requests/hour)

2. **Sliding Window**:  
   More precise counting with overlapping windows

3. **Token Bucket**:  
   Allows bursting up to maximum capacity

The App (PiCliq) implementation primarily uses **sliding window with per-second precision**.

### Key Components

| Component | Purpose |
|-----------|---------|
| `RateLimitService` | Core rate limiting logic |
| `rateLimit` middleware | Express middleware integration |
| Redis Store | Distributed rate limit tracking |
| Constants | Centralized configuration |

## Implementation Details

### Architecture Diagram

```
Client Request → Express Middleware → RateLimitService → Redis
                                   ↳ (Headers) → Client
                                   ↳ (Logs) → Monitoring
```

### Flow Explanation

1. Request enters Express middleware
2. Middleware identifies rate limit key (IP + Tenant)
3. Service checks Redis for current count
4. Decision made to allow/reject request
5. Appropriate headers added to response
6. Request either processed or rejected

## Configuration Options

### Rate Limit Constants (`rateLimit.constants.ts`)

```typescript
export const RATE_LIMIT_TIMES = {
  SECOND: 1,
  MINUTE: 60,
  HOUR: 3600,
  DAY: 86400,
};

export const RATE_LIMIT_CONFIGS = {
  GLOBAL: {
    KEY_PREFIX: 'rl-global',
    POINTS: 1000, // Requests
    DURATION: RATE_LIMIT_TIMES.HOUR, // Time window
    BLOCK_DURATION: undefined, // No blocking
    TENANT_AWARE: false,
  },
  // ... other configurations
};
```

### Configuration Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `KEY_PREFIX` | string | Redis key prefix |
| `POINTS` | number | Max requests allowed |
| `DURATION` | number | Time window in seconds |
| `BLOCK_DURATION` | number? | Optional blocking period |
| `TENANT_AWARE` | boolean | Whether to scope by tenant |

## Usage Examples

### Basic Route Protection

```typescript
import { rateLimit } from '@/middlewares/rateLimit.middleware';
import { RATE_LIMIT_NAMES } from '@/config/rateLimit/rateLimit.constants';

// Apply global limits to all routes
app.use(rateLimit(RATE_LIMIT_NAMES.GLOBAL));
```

### Endpoint-Specific Limits

```typescript
// Stricter limits for auth endpoints
router.post('/login', 
  rateLimit(RATE_LIMIT_NAMES.AUTH),
  authController.login
);

// Higher limits for public API
router.get('/public-data',
  rateLimit(RATE_LIMIT_NAMES.PUBLIC),
  publicController.getData
);
```

### Dynamic Rate Limiting

```typescript
// Custom limits based on user tier
router.get('/premium-content',
  async (req, res, next) => {
    if (req.user.isPremium) {
      return rateLimit(RATE_LIMIT_NAMES.PREMIUM)(req, res, next);
    }
    return rateLimit(RATE_LIMIT_NAMES.STANDARD)(req, res, next);
  },
  contentController.getPremium
);
```

## Advanced Scenarios

### Custom Key Generation

```typescript
// Custom rate limiter for API keys
await rateLimitService.createLimiter('api-keys', {
  keyPrefix: 'rl-api-keys',
  points: 100,
  duration: RATE_LIMIT_TIMES.HOUR,
  customKeyGenerator: (req) => `api-key:${req.apiKey}`,
});
```

### Tiered Rate Limiting

```typescript
// Apply multiple rate limits sequentially
router.get('/sensitive-operation',
  rateLimit(RATE_LIMIT_NAMES.GLOBAL),
  rateLimit(RATE_LIMIT_NAMES.SENSITIVE),
  sensitiveController.operation
);
```

### Burst Protection

```typescript
// Allow short bursts but limit sustained traffic
await rateLimitService.createLimiter('burst-protection', {
  keyPrefix: 'rl-burst',
  points: 30, // Initial burst capacity
  duration: 10, // Per 10 seconds
  blockDuration: RATE_LIMIT_TIMES.MINUTE,
});
```

## Monitoring & Troubleshooting

### Response Headers

All responses include these headers:

| Header | Example | Description |
|--------|---------|-------------|
| `X-RateLimit-Limit` | 100 | Total requests allowed |
| `X-RateLimit-Remaining` | 42 | Remaining requests |
| `X-RateLimit-Reset` | 1678901234 | Unix timestamp of reset |
| `Retry-After` | 60 | Seconds to wait (when limited) |

### Logging Examples

**Normal request:**
```json
{
  "level": "debug",
  "message": "Rate limit consumed",
  "key": "tenant-1234:127.0.0.1",
  "limiter": "api",
  "remaining": 42
}
```

**Rate limited:**
```json
{
  "level": "warn",
  "message": "Rate limit exceeded",
  "key": "tenant-1234:127.0.0.1",
  "limiter": "auth",
  "retryAfter": 60
}
```

## Best Practices

1. **Start Strict, Loosen Later**:  
   Begin with conservative limits and adjust based on metrics

2. **Tiered Limits**:  
   Apply different limits to different user roles/endpoints

3. **Monitor Key Metrics**:  
   - Rejection rates per endpoint
   - Redis memory usage
   - Limiter effectiveness

4. **Client Communication**:  
   Always include rate limit headers in responses

5. **Graceful Degradation**:  
   Ensure system remains operational when Redis is unavailable

## FAQ

**Q: How are limits applied in a multi-tenant environment?**  
A: By default, limits are scoped by tenant ID (from `x-tenant-id` header) + IP address.

**Q: What happens when Redis is down?**  
A: The system falls back to in-memory limits with the same thresholds.

**Q: Can I have different limits for different API versions?**  
```typescript
// Version-specific limits
router.get('/v2/new-endpoint',
  rateLimit('api-v2'),
  v2Controller.newEndpoint
);
```

**Q: How to handle mobile clients with changing IPs?**  
```typescript
// Use authenticated user ID instead of IP
customKeyGenerator: (req) => req.user.id
```

**Q: Can I implement a "leaky bucket" strategy?**  
```typescript
await rateLimitService.createLimiter('leaky-bucket', {
  keyPrefix: 'rl-leaky',
  points: 10, // Bucket size
  duration: 1, // 1 request per second
});
```