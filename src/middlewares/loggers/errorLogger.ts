import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AppError } from '@/utils/tools/appError';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';

/**
 * Error Logging Middleware.
 *
 * This middleware enhances error handling for the application by:
 *
 * 1. **Handling Specific Error Types**:
 *    - **MongoDB Errors**:
 *      - `Duplicate Key Errors (E11000)`: Provides user-friendly messages for duplicate key violations.
 *      - `Validation Errors`: Extracts and formats validation error messages from Mongoose.
 *      - `Cast Errors`: Handles invalid MongoDB ObjectId errors.
 *    - **Operational Errors**: Errors generated using the `AppError` class.
 *    - **Generic Errors**: Catches unexpected errors and provides a generic message.
 *
 * 2. **Logging Errors**:
 *    - Logs all error details to a file (`errLog.txt`) using `eventsLoggerHelper`.
 *    - Structured logging for `AppError` instances and stack traces for generic errors.
 *
 * 3. **Client-Friendly Responses**:
 *    - Sends concise, user-friendly error messages to the client.
 *    - Provides stack traces in responses during development for debugging purposes.
 *
 * 4. **Consistent Error Handling**:
 *    - Wraps MongoDB and other specific errors into instances of `AppError` for uniformity.
 *
 * @param err - The error object passed by Express. Can be a MongoDB error, Mongoose validation error, or any generic error.
 * @param req - The request object, representing the HTTP request.
 * @param res - The response object, representing the HTTP response.
 * @param next - The next middleware function in the Express pipeline.
 *
 * @example
 * app.use(errLogger);
 */
export const errLogger = (
    err: any,
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {
    const isAppError = err instanceof AppError;
    const isDuplicateKeyError = err?.code === 11000 && err?.keyValue;
    let statusCode = err.statusCode || 500;
    const status = statusCode === 500 ? 'error' : 'fail';
    let message = err.message || 'An unexpected error occurred';
  
    // Handle Duplicate Key Errors (E11000)
    if (isDuplicateKeyError) {
      const field = Object.keys(err.keyValue)[0];
      const value = err.keyValue[field];
      message = `Duplicate value: The ${field} "${value}" is already in use.`;
      err = AppError.BadRequest(message);
      statusCode = 400;
    }
  
    // Handle Mongoose Validation Errors
    else if (err instanceof mongoose.Error.ValidationError) {
      const errorDetails = Object.values(err.errors)
        .map((e) => e.message)
        .join(', ');
      message = `Validation error: ${errorDetails}`;
      err = AppError.BadRequest(message);
      statusCode = 400;
    }
  
    // Handle Cast Errors (e.g., invalid ObjectId)
    else if (err instanceof mongoose.Error.CastError) {
      message = `Invalid ${err.path}: ${err.value}`;
      err = AppError.BadRequest(message);
      statusCode = 400;
    }
  
    // Prepare structured log message
    const logMessage = isAppError
      ? `AppError: ${JSON.stringify(err.toLogFormat?.() || err, null, 2)}`
      : `${err.name || 'Error'}: ${message}\nStack trace: ${err.stack}`;
  
    eventsLoggerHelper(logMessage, 'errLog.txt');
  
    // Client response
    const response = {
      statusCode,
      status,
      message,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    };
  
    res.status(statusCode).json(response);
  
    next();
  };
  