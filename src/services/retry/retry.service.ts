import { 
  retry, 
  handleAll, 
  ExponentialBackoff, 
  wrap, 
  timeout, 
  TimeoutStrategy,
  IPolicy,
  IFailureEvent
} from 'cockatiel';
import { eventsLoggerHelper, LogMessage } from '@/utils/helpers/eventsLogger.helper';
import { __debug } from '@/config/others/debuggingConfig';
import { AppError } from '@/utils/tools/appError';

/**
 * Configuration interface for retry behavior
 * @interface RetryConfig
 * @property {number} maxAttempts - Maximum number of retry attempts (1-10)
 * @property {number} baseDelayMs - Initial delay between retries in milliseconds (min 100ms)
 * @property {number} maxDelayMs - Maximum delay between retries in milliseconds (1000-30000ms)
 * @property {number} jitterFactor - Randomization factor for delays (0-1)
 * @property {number} timeoutMs - Global timeout for all retries in milliseconds (1000-30000ms)
 */
interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitterFactor: number;
  timeoutMs: number;
}

/**
 * Extended retry configuration including logging properties
 * @interface ExtendedRetryConfig
 * @extends RetryConfig
 * @property {string} logFile - Path to log file for retry operations
 */
interface ExtendedRetryConfig extends RetryConfig {
  logFile: string;
}

/**
 * Custom error class for non-retryable operations
 * @class NonRetryableError
 * @extends Error
 */
class NonRetryableError extends Error {
  /**
   * Creates a NonRetryableError instance
   * @param {string} message - Error message
   */
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableError';
  }
}

/**
 * Service for handling operations with automatic retry capabilities
 * @class RetryService
 * 
 * @example
 * // Basic usage
 * const retryService = new RetryService({
 *   maxAttempts: 3,
 *   baseDelayMs: 100,
 *   maxDelayMs: 10000,
 *   jitterFactor: 0.2,
 *   timeoutMs: 5000,
 *   logFile: '/logs/retry.log'
 * });
 * 
 * await retryService.executeWithRetry(
 *   async () => fetchData(),
 *   { operation: 'fetch-data' }
 * );
 */
export class RetryService {
  private readonly retryConfig: ExtendedRetryConfig;
  private readonly defaultPolicy: IPolicy;

  /**
   * Creates a RetryService instance
   * @constructor
   * @param {ExtendedRetryConfig} config - Configuration for retry behavior
   * @throws {Error} If configuration is invalid
   */
  constructor(config: ExtendedRetryConfig) {
    this.validateConfig(config);
    this.retryConfig = config;
    this.defaultPolicy = this.createDefaultPolicy();

    __debug({
      pathName: '[retry.service] (constructor)',
      message: 'Retry service initialized',
      config: this.sanitizeConfigForLogging(config)
    });
  }

  /**
   * Validates retry configuration parameters
   * @private
   * @param {ExtendedRetryConfig} config - Configuration to validate
   * @throws {Error} If any configuration parameter is invalid
   */
  private validateConfig(config: ExtendedRetryConfig): void {
    if (!config.logFile) {
      throw new Error('logFile path is required');
    }
    if (config.timeoutMs > config.maxDelayMs * config.maxAttempts) {
      throw new Error(`Timeout (${config.timeoutMs}ms) should be less than maxAttempts * maxDelayMs`);
    }
  }

  /**
   * Removes sensitive information from config before logging
   * @private
   * @param {ExtendedRetryConfig} config - Original configuration
   * @returns {Partial<ExtendedRetryConfig>} Sanitized configuration
   */
  private sanitizeConfigForLogging(config: ExtendedRetryConfig): Partial<ExtendedRetryConfig> {
    const { logFile, ...rest } = config;
    return rest;
  }

  /**
   * Creates the default retry policy based on configuration
   * @private
   * @returns {IPolicy} Configured retry policy instance
   */
  private createDefaultPolicy(): IPolicy {
    const backoffOptions = {
      initialDelay: this.retryConfig.baseDelayMs,
      maxDelay: this.retryConfig.maxDelayMs
    };

    // Add jitter if configured
    if (this.retryConfig.jitterFactor > 0) {
      Object.assign(backoffOptions, { jitter: true });
    }

    const retryPolicy = retry(handleAll, {
      maxAttempts: this.retryConfig.maxAttempts,
      backoff: new ExponentialBackoff(backoffOptions)
    });

    const timeoutPolicy = timeout(
      this.retryConfig.timeoutMs,
      TimeoutStrategy.Aggressive
    );

    const combinedPolicy = wrap(retryPolicy, timeoutPolicy);

    combinedPolicy.onFailure(({ reason, handled }: IFailureEvent) => {
      const error = reason instanceof Error ? reason : new Error(String(reason));
      this.logError('Operation failed', {
        error: error.message,
        handled,
        isRetryable: !(error instanceof NonRetryableError),
        stack: error.stack
      });
    });

    return combinedPolicy;
  }

  /**
   * Logs an error message with context
   * @private
   * @param {string} message - Error message
   * @param {Record<string, unknown>} [data] - Additional error data
   * @returns {Promise<void>}
   */
  private async logError(message: string, data?: Record<string, unknown>): Promise<void> {
    const logData: LogMessage = {
      message,
      level: 'error',
      ...data,
      timestamp: new Date().toISOString(),
      service: 'retry-service'
    };

    await eventsLoggerHelper(logData, this.retryConfig.logFile);
    console.error(`[RetryService] ${message}`, data);
  }

  /**
   * Logs debug information
   * @private
   * @param {string} message - Debug message
   * @param {Record<string, unknown>} [data] - Additional debug data
   * @returns {Promise<void>}
   */
  private async logDebug(message: string, data?: Record<string, unknown>): Promise<void> {
    const logData: LogMessage = {
      message,
      level: 'debug',
      ...data,
      timestamp: new Date().toISOString(),
      service: 'retry-service'
    };

    __debug({
      pathName: '[retry.service]',
      message,
      ...data
    });

    await eventsLoggerHelper(logData, this.retryConfig.logFile);
  }

  /**
   * Executes an operation with automatic retry logic
   * @template T - Type of the operation's return value
   * @param {() => Promise<T>} operation - Async operation to execute
   * @param {Record<string, unknown>} [context] - Context information for logging
   * @param {IPolicy} [customPolicy] - Custom retry policy (overrides default)
   * @returns {Promise<T>} Result of the successful operation
   * @throws {AppError} When operation fails after all retries
   * 
   * @example
   * // Basic usage
   * const result = await retryService.executeWithRetry(
   *   async () => api.fetchData(),
   *   { operation: 'fetch-data' }
   * );
   * 
   * @example
   * // With custom policy
   * const customPolicy = retryService.createCustomPolicy({
   *   maxAttempts: 5,
   *   timeoutMs: 10000
   * });
   * await retryService.executeWithRetry(fetchData, {}, customPolicy);
   */
  public async executeWithRetry<T>(
    operation: () => Promise<T>,
    context?: Record<string, unknown>,
    customPolicy?: IPolicy
  ): Promise<T> {
    if (typeof operation !== 'function') {
      throw AppError.BadRequest('Operation must be a function', 'INVALID_OPERATION');
    }

    const policy = customPolicy || this.defaultPolicy;
    const executionContext = {
      ...context,
      tenant: context?.tenant || 'unknown',
      operation: context?.operation || 'unknown',
    };

    await this.logDebug('Starting retry operation', {
      context: executionContext,
      policyConfig: {
        maxAttempts: this.retryConfig.maxAttempts,
        timeoutMs: this.retryConfig.timeoutMs
      }
    });

    try {
      return await policy.execute(async () => {
        try {
          const result = await operation();
          await this.logDebug('Operation succeeded', { 
            context: executionContext 
          });
          return result;
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          await this.logDebug('Operation attempt failed', {
            error: errorMessage,
            context: executionContext,
            willRetry: !this.shouldNotRetry(error)
          });

          if (this.shouldNotRetry(error)) {
            throw new NonRetryableError(errorMessage);
          }

          throw error;
        }
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isRetryable = !(error instanceof NonRetryableError);

      await this.logError('Operation failed after all attempts', {
        error: errorMessage,
        context: executionContext,
        isRetryable,
        finalAttempt: true,
        stack: error instanceof Error ? error.stack : undefined
      });

      if (isRetryable) {
        throw AppError.ServiceUnavailable(`Operation failed: ${errorMessage}`)
          .withRetryAfter(0, 0, 0);
      } else {
        throw AppError.BadRequest(`Operation failed: ${errorMessage}`);
      }
    }
  }

  /**
   * Determines if an error should not trigger a retry
   * @private
   * @param {unknown} error - Error to evaluate
   * @returns {boolean} True if error should not be retried
   */
  private shouldNotRetry(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    
    const nonRetryablePatterns = [
      'Invalid credentials',
      'Validation failed',
      'Not found',
      'Permission denied',
      'Unauthorized',
      'Business context required'
    ];

    return nonRetryablePatterns.some(pattern => 
      error.message.includes(pattern)
    );
  }

  /**
   * Creates a custom retry policy with override options
   * @param {Object} options - Policy configuration overrides
   * @param {number} [options.maxAttempts] - Maximum retry attempts
   * @param {number} [options.baseDelayMs] - Initial retry delay
   * @param {number} [options.maxDelayMs] - Maximum retry delay
   * @param {number} [options.timeoutMs] - Operation timeout
   * @returns {IPolicy} Configured retry policy
   * 
   * @example
   * // Create a custom policy
   * const policy = retryService.createCustomPolicy({
   *   maxAttempts: 5,
   *   timeoutMs: 10000
   * });
   */
  public createCustomPolicy(options: {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    timeoutMs?: number;
  }): IPolicy {
    const backoffOptions = {
      initialDelay: options.baseDelayMs ?? this.retryConfig.baseDelayMs,
      maxDelay: options.maxDelayMs ?? this.retryConfig.maxDelayMs
    };

    if (this.retryConfig.jitterFactor > 0) {
      Object.assign(backoffOptions, { jitter: true });
    }

    const retryPolicy = retry(handleAll, {
      maxAttempts: options.maxAttempts ?? this.retryConfig.maxAttempts,
      backoff: new ExponentialBackoff(backoffOptions)
    });

    const timeoutPolicy = timeout(
      options.timeoutMs ?? this.retryConfig.timeoutMs,
      TimeoutStrategy.Aggressive
    );

    return wrap(retryPolicy, timeoutPolicy);
  }
}
