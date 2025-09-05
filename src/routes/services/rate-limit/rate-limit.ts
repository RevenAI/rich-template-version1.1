// src/routes/admin/rateLimit.admin.routes.ts
import express from 'express';
import { RATE_LIMIT_NAMES } from '@/config/rate-limit/rateLimit.constants';
import isSystemAdmin from '@/middlewares/global/isSystemAdmin';
import { rateLimit } from '@/middlewares/global/rateLimit.middleware';
//import isAuthenticated from '@/middlewares/global/isAuthenticated';
import ResetRateLimitController from '@/controllers/services/rate-limit/reset.controller';

const resetRateLimitRouter = express.Router();

// Apply admin authentication and strict rate limits
//resetRateLimitRouter.use(isAuthenticated);
resetRateLimitRouter.use(isSystemAdmin);
resetRateLimitRouter.use(rateLimit(RATE_LIMIT_NAMES.STRICT));

// User-specific reset
resetRateLimitRouter.post('/rate-limit/reset-user', ResetRateLimitController.resetUserLimit);

// Tenant-wide reset
resetRateLimitRouter.post('/rate-limit/reset-tenant', ResetRateLimitController.resetTenantLimits);

// System-wide reset (super admin only)
resetRateLimitRouter.post('/rate-limit/reset-all', ResetRateLimitController.resetAllLimits);

export default resetRateLimitRouter;