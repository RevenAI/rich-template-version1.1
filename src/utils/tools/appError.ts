/**
 * Custom error handling class to provide application-specific errors.
 * 
 * @class AppError
 * @extends {Error}
 * 
 * @param {number} statusCode - HTTP status code (e.g., 400, 404, 500).
 * @param {string} message - Error message for the client.
 * @param {string} [errorCode] - Optional custom error code for debugging.
 * @param {boolean} [isOperational=true] - Whether the error is operational (e.g., user error vs. system error).
 * @param {boolean} [logError=true] - Whether to log the error to a file.
 * @param {string} [name=null] - Custom name for the error (e.g., system errors like ENOENT).
 * 
 * @example
 * // Example 1: BadRequest
 * const badRequestError = new AppError({statusCode: 400, 'Bad request, missing required parameters'});
 * console.log(badRequestError.toClientFormat());
 * // Response: { statusCode: 400, message: 'Bad request, missing required parameters' }
 * 
 * @example
 * // Example 2: Using static factory method to create a Forbidden error
 * const forbiddenError = AppError.Forbidden('You do not have permission to access this resource');
 * console.log(forbiddenError.toClientFormat());
 * // Response: { statusCode: 403, message: 'You do not have permission to access this resource' }
 * 
 * @example
 * // Example 3: Creating a generic Internal Server Error
 * const internalError = AppError.InternalServerError('Unexpected server error');
 * console.log(internalError.toClientFormat());
 * // Response: { statusCode: 500, message: 'Unexpected server error' }
 */

/**
 * Static methods to create common error types.
 * 
 * @static
 * @memberof AppError
 */

import { isProdMode } from '@/config/appConfig';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';

export interface AppErrorProps {
  statusCode: number;
  status?: string;
  message: string;
  errorCode?: string | null;
  isOperational?: boolean;
  logError?: boolean;
  name?: string | null;
  details?: Record<string, any>;
  retryAfter?: number;
  limit?: number;
  reset?: number;
}

class AppError extends Error {
  statusCode: number;
  status?: string;
  errorCode?: string | null;
  isOperational: boolean;
  logError: boolean;
  timestamp: Date;
  name: string;
  details?: Record<string, any>;
  retryAfter?: number;
  limit?: number;
  reset?: number;

  /**
   * Creates an application-specific error instance.
   * 
   * @param {number} statusCode - HTTP status code (e.g., 400, 404).
   * @param {string} message - Error message for the client.
   * @param {string} [errorCode] - Optional custom error code for debugging.
   * @param {boolean} [isOperational=true] - Indicates whether the error is operational (vs. a bug).
   * @param {boolean} [logError=true] - Whether the error should be logged.
   * @param {string} [name] - Custom name for the error (e.g., system errors like ENOENT).
   */
  constructor({
    statusCode,
    status,
    message,
    errorCode = null,
    isOperational = true,
    logError = true,
    name = null,
    details = undefined,
    retryAfter = undefined,
    limit = undefined,
    reset = undefined,
  }: AppErrorProps) {
    super(message);

    this.statusCode = statusCode || 500;
    this.status = status || (String(statusCode).startsWith('4') ? 'fail' : 'error');
    this.errorCode = errorCode;
    this.isOperational = isOperational;
    this.logError = logError;
    this.timestamp = new Date();
    this.name = name || 'AppError';
    this.details = details;
    this.retryAfter = retryAfter;
    this.limit = limit;
    this.reset = reset;

    if (!isProdMode) {
      Error.captureStackTrace(this, this.constructor);
    }

    // Log error if logging is enabled
    if (this.logError) {
      this.logToFile();
    }
  }

  /**
   * Logs the error to the specified log file.
   * Default log file: `resLog.txt`.
   */
 async logToFile(): Promise<void> {
 // protected async logToFile(): Promise<void> {
    const separator = '................................................';
    const logMessage = `\n${separator}\n${this.name || 'Error'}: ${this.message}\nStack trace: ${this.stack}\n${separator}`;
    await eventsLoggerHelper(logMessage, 'resLog.txt');
  }

  /**
   * Formats the error for logging purposes.
   * @returns {Object} - Error details for logs.
   */
  toLogFormat(): object {
    return {
      statusCode: this.statusCode,
      message: this.message,
      errorCode: this.errorCode,
      isOperational: this.isOperational,
      timestamp: this.timestamp,
      stack: this.stack,
      name: this.name,
    };
  }

  /**
   * Formats the error for client-facing responses.
   * @returns {Object} - Error details for the client.
   */
  toClientFormat(): object {
    return {
      statusCode: this.statusCode,
      message: this.message,
      ...(this.errorCode && { errorCode: this.errorCode }), // Include errorCode if present.
      ...(this.details && { details: this.details })
    };
  }

   /**
   *  Chainable method to add retry-after seconds to the error instance
   */
  // withRetryAfter(seconds: number): this {
   // this.retryAfter = seconds;
   // return this;
  //}

  withRetryAfter(limit: number, reset: number, retryAfter: number): this {
      this.limit = limit;
      this.reset = reset;
      this.retryAfter = retryAfter;
      return this;
  }

  /**
   * Static factory methods for common errors.
   */
  static BadRequest(message: string, errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 400, message, errorCode });
  }

  static Unauthorized(message: string, errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 401, message, errorCode });
  }

  static Forbidden(message: string, errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 403, message, errorCode });
  }

  static NotFound(message: string, errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 404, message, errorCode });
  }

  static UnprocessableEntity(message: string, errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 422, message, errorCode });
  }

  static Conflict(message: string, errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 409, message, errorCode });
  }

  static InternalServerError(message: string = 'Something went wrong.', errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 500, message, errorCode, isOperational: false });
  }
  
  static ServiceUnavailable(message: string = 'Service temporarily unavailable', errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 503, message, errorCode, isOperational: false });
  }

  static TooManyRequests(message: string = 'Too many requests, please try again later', errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 429, message, errorCode, isOperational: false });
  }

  static PayloadTooLarge(message: string = 'Payload Too Large', errorCode: string | null = null): AppError {
    return new AppError({ statusCode: 413, message, errorCode, isOperational: false });
  }

  static isAppError(error: any): error is AppError {
    return error instanceof AppError;
  }  

  /**
   * Static factory for handling specific system errors (e.g., ENOENT).
   * @param {Error} systemError - A system error (e.g., Node.js error).
   * @returns {AppError} - An AppError instance wrapping the system error.
   */
  
  static FromSystemError(systemError: Error): AppError {
    
    const { message, name } = systemError;
    const code = (systemError as NodeJS.ErrnoException).code;

    const statusCode = code === 'ENOENT' ? 404 : 500;
    const isOperational = code === 'ENOENT' || code === 'EACCES';
    return new AppError({
      statusCode,
      message: message || 'A system error occurred.',
      errorCode: code,
      isOperational,
      logError: true,
      name,
    });
  }
}

export { AppError };
