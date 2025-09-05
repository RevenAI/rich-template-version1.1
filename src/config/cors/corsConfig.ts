import { Request, Response, NextFunction } from 'express';
import allowedOrigins from '@/config/cors/allowedOrigins';
import { isProdMode } from '@/config/appConfig';

interface CorsConfig {
  ALLOW_METHODS: string;
  ALLOW_HEADERS: string;
  PREFLIGHT_OPTION: string;
  TRUE: string;
  FALSE: string;
  CACHE_TIMEOUT: string;
  PROD_OPTIONS: {
    ALLOW_METHODS: string;
    CACHE_TIMEOUT: string;
  };
}

const CONFIG: CorsConfig = {
  ALLOW_METHODS: "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  ALLOW_HEADERS: "Content-Type, Authorization, x-user-role, x-file-quota-enabled, x-file-quota-maxfiles, x-file-quota-maxstoragemb",
  PREFLIGHT_OPTION: "OPTIONS",
  TRUE: "true",
  FALSE: "false",
  CACHE_TIMEOUT: "3600",
  PROD_OPTIONS: {
    ALLOW_METHODS: "GET, POST, OPTIONS",
    CACHE_TIMEOUT: "1800"
  }
};

const corsConfig = (req: Request, res: Response, next: NextFunction): void => {
  const origin = req.headers.origin;

  // Set environment-appropriate values
  const methods = isProdMode ? CONFIG.PROD_OPTIONS.ALLOW_METHODS : CONFIG.ALLOW_METHODS;
  const maxAge = isProdMode ? CONFIG.PROD_OPTIONS.CACHE_TIMEOUT : CONFIG.CACHE_TIMEOUT;

  // Set CORS headers
  res.setHeader("Access-Control-Allow-Credentials", CONFIG.TRUE);
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", CONFIG.ALLOW_HEADERS);
  res.setHeader("Access-Control-Max-Age", maxAge);

  // Enhanced exposed headers
  const exposedHeaders = [
    "X-Authenticated-User",
    "X-Auth-Model",
    "X-Token-Expiry",
    "X-Business-Id",
    "X-User-Role",
    "X-File-Quota-Enabled",
    "X-File-Quota-MaxFiles",
    "X-File-Quota-MaxStorageMB",
    "Retry-After",
    "X-RateLimit-Limit",
    "X-RateLimit-Remaining",
    "X-RateLimit-Reset"
  ];

  // Add dev-only headers in development
  if (!isProdMode) {
    exposedHeaders.push("X-Debug-Info", "X-Request-ID");
  }

  res.setHeader("Access-Control-Expose-Headers", exposedHeaders.join(", "));

  // Origin validation
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  } else if (origin && !isProdMode) {
    console.log("Invalid origin:", origin);
    // In development, we might allow all origins for testing
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else if (origin) {
    // In production, we can log invalid origin attempts
    // to a monitoring system
    console.log('Invalid CORS origin:', origin);
  }

  // Handle preflight requests
  if (req.method === CONFIG.PREFLIGHT_OPTION) {
    res.status(204).end();
    return; // Explicit return to ensure we don't call next()
  }

  next();
};

export default corsConfig;