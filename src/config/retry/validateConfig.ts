import { __debug } from '@/config/others/debuggingConfig';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import { AppError } from '@/utils/tools/appError';

/**
 * Custom error class for configuration validation failures.
 * Extends AppError with specific properties for configuration issues.
 * 
 * @class ConfigValidationError
 * @extends {AppError}
 * 
 * @param {string} message - Description of the validation error
 * @param {Record<string, unknown>} [details] - Additional error details
 * 
 * @example
 * throw new ConfigValidationError('Invalid retry configuration', { config: retryConfig });
 */
export class ConfigValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super({
      statusCode: 500,
      message: `Configuration validation failed: ${message}`,
      errorCode: 'CONFIG_VALIDATION_ERROR',
      isOperational: true,
      details
    });
    this.name = 'ConfigValidationError';
  }
}

/**
 * Validates a configuration object against provided validation rules.
 * 
 * @template T - Type of the configuration object being validated
 * @param {T} retryConfig - Configuration object to validate
 * @param {{ [K in keyof T]: (value: T[K]) => boolean }} validators - Validation rules for each config property
 * @param {string} [context] - Optional context for logging purposes
 * @returns {Promise<T>} Validated configuration object
 * @throws {ConfigValidationError} When validation fails
 * 
 * @example
 * const validatedConfig = await validateConfig(
 *   { maxAttempts: 3, timeout: 5000 },
 *   {
 *     maxAttempts: (val) => val > 0 && val <= 10,
 *     timeout: (val) => val > 0
 *   },
 *   'retry-service-config'
 * );
 */
export async function validateConfig<T>(
  retryConfig: T,
  validators: { [K in keyof T]: (value: T[K]) => boolean },
  context?: string
): Promise<T> {
  const validationContext = context || 'config-validator';
  const errors: string[] = [];

  // Validate each configuration property
  for (const key in validators) {
    if (!validators[key](retryConfig[key])) {
      errors.push(`Invalid value for ${key}: ${JSON.stringify(retryConfig[key])}`);
    }
  }

  if (errors.length > 0) {
    const errorMessage = errors.join('\n');
    const errorDetails = {
      retryConfig,
      validationErrors: errors,
      context: validationContext
    };

    // Log detailed error information to file
    await eventsLoggerHelper({
      message: 'Retry configuration validation failed',
      context: validationContext,
      retryConfig,
      errors,
      timestamp: new Date().toISOString()
    }, 'config-errors.log');

    // Development debug logging
    __debug({
      pathName: `[${validationContext}] (validateConfig)`,
      error: errorMessage,
      retryConfig,
      validationErrors: errors
    });

    throw new ConfigValidationError(errorMessage, errorDetails);
  }

  // Log successful validation
  __debug({
    pathName: `[${validationContext}] (validateConfig)`,
    message: 'Retry configuration validated successfully',
    retryConfig
  });

  return retryConfig;
}