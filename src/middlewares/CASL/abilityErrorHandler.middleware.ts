import { isDevMode } from '@/config/appConfig';
import { AppError } from '@/utils/tools/appError';
import { ForbiddenError, MongoAbility } from '@casl/ability'; 
import { Request, Response, NextFunction } from 'express';

/**
 * Global error handler for authorization and application-level errors
 * 
 * Express error handling middleware that centralizes error responses.
 * Handles different error types with appropriate HTTP responses:
 * - CASL ForbiddenError (403 Forbidden)
 * - Custom AppError (with status code and message)
 * - All other errors (500 Internal Server Error)
 * 
 * @param {Error | ForbiddenError<MongoAbility> | AppError} err - The error object
 * @param {Request} req - Express request object
 * @param {Response} res - Express response object
 * @param {NextFunction} next - Express next function
 * @returns {Response | void} Returns an error response or passes to next middleware
 * 
 * @example
 * // Basic usage in Express app
 * import express from 'express';
 * import abilityErrorHandler from './middleware/abilityErrorHandler';
 * 
 * const app = express();
 * // ... other middleware and routes
 * app.use(abilityErrorHandler); // Must be last middleware
 * 
 * @example
 * // Throwing errors that will be handled:
 * router.get('/protected', (req, res, next) => {
 *   try {
 *     if (!req.user.admin) {
 *       throw new ForbiddenError('Admin access required');
 *     }
 *     // ... proceed
 *   } catch (err) {
 *     next(err); // Will be handled by abilityErrorHandler
 *   }
 * });
 * 
 * @example
 * // Using custom AppError
 * router.get('/resource/:id', (req, res, next) => {
 *   if (!resourceExists(req.params.id)) {
 *     return next(new AppError(404, 'Resource not found'));
 *   }
 *   // ... proceed
 * });
 */
function abilityErrorHandler(
  err: Error | ForbiddenError<MongoAbility> | AppError,
  req: Request,
  res: Response,
  next: NextFunction
): Response | void {
  try {
    // ForbiddenError from CASL
    if (err instanceof ForbiddenError) {
      return res.status(403).json({
        status: 'fail',
        message: err.message || 'You are not authorized to perform this action',
        ...(isDevMode && { stack: err.stack })
      });
    }

    // Custom application-level error
    if (err instanceof AppError) {
      return res.status(err.statusCode || 500).json({
        status: err.status || 'error',
        message: err.message || 'An unexpected application error occurred.',
        ...(isDevMode && {
          stack: err.stack,
          ...(err.details && { details: err.details })
        })
      });
    }

    // Fallback for unexpected errors
    console.error('[abilityErrorHandler] Unexpected error:', err);

    return res.status(500).json({
      status: 'error',
      message: 'Something went wrong',
      ...(isDevMode && {
        stack: err.stack
      })
    });

  } catch (internalError) {
    // Final fallback for res.status not being a function or similar
    console.error('[abilityErrorHandler] Critical failure:', internalError);

    if (typeof next === 'function') {
      return next(internalError);
    }

    // Last resort if next isn't available
    throw internalError;
  }
}

export default abilityErrorHandler;