import { Request, Response, NextFunction } from 'express';
import { AppError } from '@/utils/tools/appError';
import { ResetRateLimitServices } from '@/services/rate-limit/rateLimit.reset';
import { userRoles } from '@/lib/userRoles';
import { ModelNames } from '@/models/dbModels';
import AsyncHandler from "express-async-handler";
import BaseController from '@/controllers/base/Base.controller';
import { UserRole } from '@/types/users/IUsers.type';

class ResetRateLimitController extends BaseController {
  constructor() {
    super(ModelNames.BUSINESS);
  }

  /**
   * Reset rate limit for specific user
   * POST /admin/rate-limit/reset-user
   * Body: { limiterName: string, tenantId: string, ip?: string }
   */
  public resetUserLimit = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);
    
    const { limiterName, tenantId, ip } = req.body;

    if (!limiterName || !tenantId) {
      throw AppError.BadRequest('Missing required parameters: limiterName and tenantId are required');
    }

    const success = await ResetRateLimitServices.resetUserRateLimit(limiterName, tenantId, ip);
    
    this._sendResponse({
      res,
      statusCode: 200,
      message: success 
        ? 'User rate limit reset successfully'
        : 'No matching rate limit found',
      data: { limiterName, tenantId, ip }
    });
  });

  /**
   * Reset all rate limits for a tenant
   * POST /admin/rate-limit/reset-tenant
   * Body: { tenantId: string }
   */
  public resetTenantLimits = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);
    
    const { tenantId } = req.body;

    if (!tenantId) {
      throw AppError.BadRequest('tenantId is required');
    }

    const clearedCount = await ResetRateLimitServices.resetTenantRateLimits(tenantId);
    
    this._sendResponse({
      res,
      statusCode: 200,
      message: clearedCount > 0
        ? `Reset ${clearedCount} rate limit records for tenant`
        : 'No rate limits found for tenant',
      data: { clearedCount, tenantId }
    });
  });

  /**
   * Reset all rate limits (admin only)
   * POST /admin/rate-limit/reset-all
   */
  public resetAllLimits = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);
    if (!req.user) {
      throw AppError.Unauthorized('Unauthorized access: Insufficient privilege.');
    } 
   const role: UserRole = req.user.role;
   if (!await this._isPermitted([role])) {
       throw AppError.Unauthorized('Unauthorized access: Insufficient privilege.');
   }

    const clearedCount = await ResetRateLimitServices.resetAllRateLimits();
    
    this._sendResponse({
      res,
      statusCode: 200,
      message: `Reset ${clearedCount} rate limit records system-wide`,
      data: { clearedCount }
    });
  });
}

export default new ResetRateLimitController();