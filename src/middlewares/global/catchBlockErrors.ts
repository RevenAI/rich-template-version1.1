import { lg, __debug } from "../../config/others/debuggingConfig";
import { ClientSession } from "mongoose";
import { Response } from "express";
import { AppError } from "@/utils/tools/appError";
import { eventsLoggerHelper } from "@/utils/helpers/eventsLogger.helper";
import { logInDevMode } from "@/utils/helpers/common.helper";
import { redactSensitive } from "@/utils/helpers/redactSensitive.helper";

interface JoiErrorDetail {
  message: string;
  path: (string | number)[];
  type: string;
  context?: {
    label?: string;
    value?: any;
    [key: string]: any;
  };
}

interface AxiosErrorConfig {
  url?: string;
  method?: string;
  data?: any;
  headers?: any;
}

interface AxiosErrorResponse {
  status?: number;
  data?: any;
  headers?: any;
}

interface AxiosError extends Error {
  isAxiosError: boolean;
  config?: AxiosErrorConfig;
  code?: string;
  request?: any;
  response?: AxiosErrorResponse;
}

const isDevMode = process.env.NODE_ENV !== 'production';
const allowDebugging = lg.log_in_middleware.catchBlockErrors;
type GenericError = Error & { [key: string]: any }

/**
 * Enhanced global error handler for both transactional and non-transactional operations.
 * Handles MongoDB errors, Joi validations, Axios HTTP errors, transactions, and general exceptions with consistent formatting.
 * 
 * @function catchBlockErrors
 * @async
 * @param {unknown} error - The error object or value caught
 * @param {Response} res - Express response object
 * @param {ClientSession|null} [session=null] - Mongoose session object for transactional operations
 * @returns {Promise<void>}
 * 
 * @example
 * // Transactional operation
 * try {
 *   const session = await Model.startSession();
 *   session.startTransaction();
 *   const result = await Model.findByIdAndUpdate(id, data, { session });
 *   await session.commitTransaction();
 * } catch (error) {
 *   await catchBlockErrors(error, res, session);
 * } finally {
 *   session?.endSession();
 * }
 * 
 * @example
 * // Non-transactional operation
 * try {
 *   const data = await Model.find();
 *   res.json(data);
 * } catch (error) {
 *   await catchBlockErrors(error, res);
 * }
 */
export const catchBlockErrors = async (
  error: unknown,
  res: Response,
  session: ClientSession | null = null
): Promise<void> => {
  const normalizedError = normalizeError(error);

  try {
    await cleanupSession(session);
    const processedError = handleSpecificErrors(normalizedError);
    
    logErrorDetails(processedError);
    
    if (isDevMode) {
      await logErrorToFile(processedError, session);
    }
    
    sendErrorResponse(res, processedError);
  } catch (finalError) {
    handleCriticalError(finalError, res);
  }
};

/**
 * Normalizes any error value to a proper Error object
 * @private
 * @param {unknown} error - The error to normalize
 * @returns {GenericError} Normalized error object
 */
function normalizeError(error: unknown): GenericError {
  if (error instanceof Error) {
    return error as GenericError;
  }

  try {
    if (typeof error === 'object' && error !== null && Object.keys(error).length === 0) {
      return new Error('Empty error object received') as GenericError;
    }
    
    const errorString = typeof error === 'object' 
      ? JSON.stringify(error, Object.getOwnPropertyNames(error))
      : String(error);
      
    return new Error(errorString) as GenericError;
  } catch {
    return new Error('Unknown error occurred') as GenericError;
  }
}

/**
 * Cleans up MongoDB session if it exists and is active
 * @private
 * @async
 * @param {ClientSession|null} session - The session to clean up
 * @returns {Promise<void>}
 */
async function cleanupSession(session: ClientSession | null): Promise<void> {
  if (!session || typeof session.endSession !== 'function') return;

  try {
    if (typeof session.inTransaction === 'function' && session.inTransaction()) {
      await session.abortTransaction();
    }
    await session.endSession();
    if (allowDebugging) __debug("✅ Session cleanup completed");
  } catch (abortError) {
    await handleAbortError(abortError);
  }
}

/**
 * Handles session abort errors specifically
 * @private
 * @async
 * @param {unknown} abortError - The abort error
 * @returns {Promise<void>}
 */
async function handleAbortError(abortError: unknown): Promise<void> {
  const separator = '─'.repeat(50);
  const errorLog = `\n${separator}\n${
    abortError instanceof Error ? abortError.stack : String(abortError)
  }\n${separator}\n`;
  await eventsLoggerHelper(errorLog, 'transaction_abort_errors.log');
  if (allowDebugging) __debug(`⚠️ Transaction Abort Error: ${errorLog}`);
}

/**
 * Processes different error types into standardized AppError instances
 * @private
 * @param {GenericError} error - The error to process
 * @returns {AppError} Properly formatted AppError instance
 */
function handleSpecificErrors(error: GenericError): AppError {
  console.log("[catchBlockkError] 🔍 Error source code:\n", error.stack);

  // Already formatted AppError
  if (error instanceof AppError) {
    return error;
  }

  // ✅ Handle Axios errors
  if (isAxiosError(error)) {
    return handleAxiosError(error as AxiosError);
  }

  // Handle Joi validation errors
  if (error.isJoi) {
    return handleJoiError(error);
  }

  // Handle authorization errors
  if (isAuthorizationError(error)) {
    return AppError.Forbidden(getErrorMessage(error) || 'Authorization failed');
  }

  // Handle MongoDB duplicate key errors
  if (isDuplicateKeyError(error)) {
    return handleDuplicateKeyError(error);
  }

  // Handle transaction errors
  if (isTransactionError(error)) {
    return handleTransactionError(error);
  }

  // Handle system errors (ENOENT, EACCES, etc.)
  if (isSystemError(error)) {
    return AppError.FromSystemError(error);
  }

  // Default case - wrap in AppError
  return new AppError({
    statusCode: error.statusCode || 500,
    message: getErrorMessage(error),
    isOperational: false,
    name: error.name || 'UnknownError'
  });
}

/**
 * Checks if error is an Axios error
 * @private
 * @param {GenericError} error - The error to check
 * @returns {boolean} True if Axios error
 */
function isAxiosError(error: GenericError): boolean {
  return (error as AxiosError).isAxiosError === true ||
         error.name === 'AxiosError' ||
         error.message?.includes('axios') ||
         error.message?.includes('network') ||
         error.message?.includes('request') ||
         error.message?.includes('ECONNREFUSED') ||
         error.message?.includes('ETIMEDOUT') ||
         error.message?.includes('ENOTFOUND');
}

/**
 * Handles Axios HTTP errors with detailed categorization
 * @private
 * @param {AxiosError} error - The Axios error
 * @returns {AppError} Formatted HTTP error
 */
function handleAxiosError(error: AxiosError): AppError {
  const axiosErr = error;

  // Server responded with error status (4xx, 5xx)
  if (axiosErr.response) {
    const status = axiosErr.response.status || 500;
    const responseData = axiosErr.response.data || {};
    const errorMessage = responseData.message || 
                         responseData.error?.message || 
                         axiosErr.message || 
                         'External API request failed';

    return new AppError({
      statusCode: status,
      message: errorMessage,
      details: {
        axios: true,
        url: redactSensitive(axiosErr.config?.url),
        method: axiosErr.config?.method,
        requestData: redactSensitive(axiosErr.config?.data),
        responseStatus: axiosErr.response.status,
        responseHeaders: axiosErr.response.headers,
        responseData: redactSensitive(responseData),
        errorCode: axiosErr.code
      },
      isOperational: status < 500, // 4xx errors are operational, 5xx are not
      name: 'AxiosError'
    });
  }

  // Network error - no response received
  if (axiosErr.request) {
    return new AppError({
      statusCode: 502,
      message: 'No response received from external service',
      details: {
        axios: true,
        url: redactSensitive(axiosErr.config?.url),
        method: axiosErr.config?.method,
        requestData: redactSensitive(axiosErr.config?.data),
        errorCode: axiosErr.code,
        errorMessage: axiosErr.message
      },
      isOperational: false,
      name: 'AxiosNetworkError'
    });
  }

  // Request configuration/setup error
  return new AppError({
    statusCode: 500,
    message: axiosErr.message || 'Axios request configuration failed',
    details: {
      axios: true,
      errorCode: axiosErr.code,
      config: redactSensitive(axiosErr.config)
    },
    isOperational: false,
    name: 'AxiosConfigError'
  });
}

/**
 * Checks if error is an authorization error
 * @private
 * @param {Error} error - The error to check
 * @returns {boolean} True if authorization error
 */
function isAuthorizationError(error: Error): boolean {
  return error.name === 'ForbiddenError' || 
         error.message?.includes('ability') || 
         error.message?.includes('CASL') ||
         error.message?.includes('permission') ||
         error.message?.includes('unauthorized') ||
         error.message?.includes('access denied');
}

/**
 * Checks if error is a MongoDB duplicate key error
 * @private
 * @param {Error & { code?: number, errorCode?: any }} error - The error to check
 * @returns {boolean} True if duplicate key error
 */
function isDuplicateKeyError(error: Error & { code?: number, errorCode?: any }): boolean {
  return error.code === 11000 && !(error.errorCode?.bypassDuplicateCheck);
}

/**
 * Checks if error is a transaction error
 * @private
 * @param {Error} error - The error to check
 * @returns {boolean} True if transaction error
 */
function isTransactionError(error: Error): boolean {
  return error.message?.includes('Given transaction number') ||
         error.message?.includes('transaction') ||
         error.message?.includes('Transaction') ||
         error.name?.includes('Transaction');
}

/**
 * Checks if error is a system error (ENOENT, EACCES, etc.)
 * @private
 * @param {Error & { code?: string }} error - The error to check
 * @returns {boolean} True if system error
 */
function isSystemError(error: Error & { code?: string }): boolean {
  return !!error.code && [
    'ENOENT', 'EACCES', 'ECONNREFUSED', 'ECONNRESET', 
    'ETIMEDOUT', 'ENOTFOUND', 'EADDRINUSE', 'EPIPE'
  ].includes(error.code);
}

/**
 * Handles Joi validation errors
 * @private
 * @param {Error & { details?: JoiErrorDetail[] }} error - The Joi error
 * @returns {AppError} Formatted validation error
 */
function handleJoiError(error: Error & { details?: JoiErrorDetail[] }): AppError {
  if (!error.details) {
    return new AppError({
      statusCode: 422,
      message: 'Validation failed',
      isOperational: true
    });
  }

  const errors = error.details.map(detail => ({
    field: detail.context?.label || detail.path.join('.'),
    message: detail.message.replace(/['"]+/g, ''),
    type: detail.type,
    ...(detail.context?.value && { value: detail.context.value })
  }));

  return new AppError({
    statusCode: 422,
    message: 'Validation failed',
    details: { validationErrors: errors },
    isOperational: true
  });
}

/**
 * Handles MongoDB duplicate key errors
 * @private
 * @param {Error & { keyValue?: Record<string, any> }} error - The duplicate key error
 * @returns {AppError} Formatted conflict error
 */
function handleDuplicateKeyError(error: Error & { keyValue?: Record<string, any> }): AppError {
  const field = Object.keys(error.keyValue || {})[0] || 'field';
  const value = error.keyValue?.[field] || 'value';
  return new AppError({
    statusCode: 409,
    message: `${field} '${value}' already exists`,
    details: {
      isConflict: true,
      field,
      value
    },
    isOperational: true
  });
}

/**
 * Handles transaction errors
 * @private
 * @param {Error} error - The transaction error
 * @returns {AppError} Formatted internal server error
 */
function handleTransactionError(error: Error): AppError {
  if (allowDebugging) __debug(`🔴 Transaction Error: ${getErrorMessage(error)}`);
  
  // Ensure we have a string for the stack trace
  const stack = error.stack || 'No stack trace available';
  eventsLoggerHelper(stack, 'transaction_errors.log');
  
  return new AppError({
    statusCode: 500,
    message: 'Transaction error. Please try again',
    isOperational: false
  });
}

/**
 * Extracts error message from any error type
 * @private
 * @param {unknown} error - The error
 * @returns {string} The error message
 */
function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) return error.message;

  try {
    return JSON.stringify(error, Object.getOwnPropertyNames(error));
  } catch {
    return 'Failed to extract error message';
  }
}

/**
 * Logs error details appropriately based on environment
 * @private
 * @param {AppError} error - The error to log
 * @returns {void}
 */
function logErrorDetails(error: AppError): void {
  if (error.logError) {
    error.logToFile();
  }

  logInDevMode({
    errorDetails: '🔴 Error Details:',
    statusCode: error.statusCode,
    message: error.message,
    stack: error.stack || 'No stack trace',
    type: error.name,
    ...(error.errorCode && { code: error.errorCode }),
    isOperational: error.isOperational
  });
}

/**
 * Logs error to file in development mode
 * @private
 * @async
 * @param {AppError} error - The error to log
 * @param {ClientSession|null} session - The active session if any
 * @returns {Promise<void>}
 */
async function logErrorToFile(error: AppError, session: ClientSession | null): Promise<void> {
  await eventsLoggerHelper(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      error: error.toLogFormat(),
      session: session ? 'active' : 'none'
    }, null, 2),
    'error_logs.json'
  );
}

/**
 * Sends properly formatted error response to client
 * @private
 * @param {Response} res - Express response object
 * @param {AppError} error - The error to send
 * @returns {void}
 */
function sendErrorResponse(res: Response, error: AppError): void {
  if (res && !res.headersSent) {
    res.status(error.statusCode).json(error.toClientFormat());
    return;
  }

  if (allowDebugging) __debug("⚠️ Response object not available or headers already sent.");
}

/**
 * Handles critical errors in the error handler itself
 * @private
 * @param {unknown} error - The critical error
 * @param {Response|null} res - Express response object if available
 * @returns {void}
 */
function handleCriticalError(error: unknown, res: Response | null): void {
  console.error('💥 CRITICAL:', isDevMode
    ? JSON.stringify({
        type: 'error_handler_failure',
        timestamp: new Date().toISOString(),
        error: {
          name: error instanceof Error ? error.name : 'UnknownError',
          message: redactSensitive(getErrorMessage(error)),
          code: (error as any)?.code || 'UNKNOWN'
        }
      }, null, 2)
    : error
  );
  
  if (res && !res.headersSent) {
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: 'A critical error occurred'
    });
  }
}

export default catchBlockErrors;