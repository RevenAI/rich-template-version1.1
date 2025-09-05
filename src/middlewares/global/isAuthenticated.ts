/**
 * @file Authentication middleware that verifies JWT tokens and establishes user context
 * @module middleware/isAuthenticated
 * @description Handles both admin (system-level) and regular (tenant-aware) user authentication
 */

import asyncHandler from 'express-async-handler';
import { Request, Response, NextFunction } from 'express';
import { verifySecretToken, TOKEN_TYPES } from '@/utils/helpers/jwt.helper';
import { AppError } from '@/utils/tools/appError';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import { isDevMode } from '@/config/appConfig';
import { AuthenticatedRequest } from '@/types/express';
import { toObjectId } from '@/utils/tools/idConverter';
import { validators } from "@/utils/helpers/validators/validators.helper";
import { UserRole } from '@/types/users/IUsers.type';
import { getModelNameFromRole } from '@/utils/helpers/common.helper';
import { Types } from 'mongoose';
import { userRoles } from '@/lib/userRoles';
import { getUserModels } from '@/models/users/getUserModels';
import { getSystemModels } from '@/models/SYSTEM-DB/helpers/getSystemModels';
import { ModelNames } from '@/models/dbModels';
import userTools from '@/utils/helpers/others/userTools.helper';

/**
 * @interface LeanAuthUser
 * @description Minimal user properties required for authentication
 */
interface LeanAuthUser {
  _id: Types.ObjectId;
  role: UserRole;
  isActive: boolean;
  email?: string;
  isSuspended?: boolean;
  isBlocked?: boolean;
  isMaster?: boolean;
}

/**
 * Express middleware that authenticates users via JWT token
 * @function isAuthenticated
 * @async
 * @description
 * - Verifies JWT from cookies or Authorization header
 * - Handles admin (system) and regular (tenant) users differently
 * - Establishes user context on successful authentication
 * - Logs all authentication attempts
 * 
 * @param {Request} req - Express request object
 * @param {Response} res - Express response object
 * @param {NextFunction} next - Express next function
 * 
 * @throws {AppError} 401 - When:
 *   - No token provided
 *   - Token verification fails
 *   - Account is suspended/blocked
 * @throws {AppError} 404 - When user account not found
 * @throws {AppError} 400 - When user role is unknown
 * @throws {AppError} 500 - When unexpected error occurs
 * 
 * @example
 * // Basic usage in route
 * router.get('/protected', isAuthenticated, controller.protectedRoute);
 * 
 * @example
 * // Error handling
 * app.use((err, req, res, next) => {
 *   if (err instanceof AppError && err.statusCode === 401) {
 *     // Handle authentication errors
 *   }
 * });
 */
const isAuthenticated = asyncHandler(async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Token extraction from cookies or Authorization header
  const token = req.cookies?.accessToken || req.header('Authorization')?.replace('Bearer ', '');

  if (!token) {
    eventsLoggerHelper(
      {
        event: 'AUTH_TOKEN_MISSING',
        message: 'Access token is missing',
        context: 'isAuthenticated',
        sourceIP: req.ip,
        userAgent: req.get('User-Agent'),
        attemptedAt: new Date().toISOString()
      },
      'auth-errors.log'
    );
    throw AppError.Unauthorized('Unauthorized access: Please log in to access this resource');
  }

  let verifiedToken;
  try {
    // Verify and decode JWT token
    verifiedToken = verifySecretToken(token, TOKEN_TYPES.ACCESS); 
    if (!verifiedToken?.userId) {
      throw AppError.Unauthorized('Access denied: Your session is invalid');
    }

    // Debug logging in development
    if (isDevMode) {
      console.debug('[isAuthenticated] Token Props', verifiedToken);
    }

  } catch (error: unknown) {
    // Handle token verification errors
    const errorMessage = error instanceof Error ? error.message : 'Unknown token verification error';
    eventsLoggerHelper(
      {
        event: 'AUTH_TOKEN_VERIFICATION_FAILED',
        context: 'isAuthenticated',
        error: errorMessage,
        tokenPayload: verifiedToken || null,
        time: new Date().toISOString()
      },
      'auth-errors.log'
    );
    throw AppError.Unauthorized(
      errorMessage.includes('expired') 
        ? 'Your session has expired' 
        : 'Invalid authentication token'
    );
  }

  try {
    const role = verifiedToken.role as UserRole; 
    let user: LeanAuthUser | null = null;

    // Admin user flow (system-level)
    if (userTools.isAdmin(role)) { 
      const { Admin } = getSystemModels([ModelNames.ADMIN]);
      validators.validateModelContext([Admin]);

      user = await Admin.findOne({
        _id: toObjectId(verifiedToken.userId), 
        role: { $in: [role] }
      }).select('_id role isActive email isSuspended isBlocked')
        .lean<LeanAuthUser>();
    } 
    // Regular user flow (tenant-aware)
    else {
      const { models, businessObjId } = await getUserModels(req, [role]);
      const UserModel = validators.resolveModel(models, role);
      validators.validateModelContext([UserModel], businessObjId);

      user = await UserModel.findOne({
        _id: toObjectId(verifiedToken.userId),
        role: { $in: [role] },
        business: businessObjId
      }).select('_id role isActive email isSuspended isBlocked isMaster')
        .lean<LeanAuthUser>();
    }

    if (!user) {
      throw AppError.NotFound('Account not found or no longer exists');
    }

    // Check account status
    if (user.isSuspended || user.isBlocked) {
      throw AppError.Unauthorized(
        `Access denied: Your account has been ${user.isBlocked ? 'blocked' : 'suspended'}. Contact support.`
      );
    }
  
    // Prepare authentication context
    const USER_MODEL_NAME = getModelNameFromRole(role.toLowerCase() as UserRole);
    if (!USER_MODEL_NAME) {
      throw AppError.BadRequest('Unknown user role: ' + role);
    }
    
    // Attach user to request
    (req as AuthenticatedRequest).user = {
      _id: toObjectId(user._id.toString()),
      role: user.role,
      isActive: user.isActive,
      email: user.email,
      ...(user.isSuspended !== undefined && { isSuspended: user.isSuspended }),
      ...(user.isBlocked !== undefined && { isBlocked: user.isBlocked }),
      ...(user.role === userRoles.ADMIN && user.isMaster !== undefined && { isMaster: user.isMaster }),
      _authMeta: {
        modelType: USER_MODEL_NAME,
        role,
      }
    };
    
    // Log successful authentication
    eventsLoggerHelper(
      {
        event: 'AUTH_SUCCESS',
        message: 'User authenticated successfully',
        userId: user._id.toString(),
        email: user.email,
        role: user.role,
        authenticatedAt: new Date().toISOString(),
        ip: req.ip
      },
      'auth-success.log'
    );

    next();
  } catch (error: unknown) {
    // Handle authentication process errors
    const statusCode = error instanceof AppError ? error.statusCode : 500;
    const errorMessage = error instanceof Error ? error.message : 'Unknown authentication error';
    
    eventsLoggerHelper(
      {
        event: 'AUTH_PROCESS_ERROR',
        error: errorMessage,
        tokenPayload: verifiedToken || null,
        refId: `AUTH-ERR-${Date.now()}`,
        route: req.originalUrl,
        method: req.method,
        ip: req.ip,
        timestamp: new Date().toISOString()
      },
      'auth-errors.log'
    );

    res.status(statusCode).json({
      success: false,
      statusCode,
      message: errorMessage,
      ...(isDevMode && error instanceof Error && {
        stack: error.stack
      })
    });
  }
});

export default isAuthenticated;
