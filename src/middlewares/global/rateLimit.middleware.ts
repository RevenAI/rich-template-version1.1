import { Request, Response, NextFunction } from 'express';
import { AppError } from '@/utils/tools/appError';
import { rateLimitService } from '@/services/rate-limit/rateLimit.service';
import { RATE_LIMIT_HEADERS } from '@/config/rate-limit/rateLimit.constants';

export function rateLimit(limiterName: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await rateLimitService.consume(req, limiterName);
      
      // Set headers (aligned with your CORS exposed headers)
      if (req.rateLimit) {
        res.set({
          [RATE_LIMIT_HEADERS.LIMIT]: req.rateLimit.limit.toString(),
          [RATE_LIMIT_HEADERS.REMAINING]: req.rateLimit.remaining.toString(),
          [RATE_LIMIT_HEADERS.RESET]: Math.floor(req.rateLimit.reset).toString()
        });
      }

      next();
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 429) {
        res.set({
          [RATE_LIMIT_HEADERS.RETRY_AFTER]: error.retryAfter?.toString() || '60',
          [RATE_LIMIT_HEADERS.LIMIT]: req.rateLimit?.limit.toString() || '0',
          [RATE_LIMIT_HEADERS.REMAINING]: '0',
          [RATE_LIMIT_HEADERS.RESET]: req.rateLimit?.reset.toString() || Math.floor(Date.now() / 1000 + 60).toString()
        });
      }
      next(error);
    }
  };
}