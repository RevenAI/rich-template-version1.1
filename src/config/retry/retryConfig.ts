import config from '@/config/appConfig';
import { validateConfig } from '@/config/retry/validateConfig';
import { __debug } from '@/config/others/debuggingConfig';

/**
 * Interface defining the structure of retry configuration
 * @interface RetryConfig
 */
export interface RetryConfig {
  /** Maximum number of retry attempts (1-10) */
  maxAttempts: number;
  /** Initial delay between retries in milliseconds (min 100ms) */
  baseDelayMs: number;
  /** Maximum delay between retries in milliseconds (min 1000ms, max 30000ms) */
  maxDelayMs: number;
  /** Jitter factor for randomizing delays (0-1) */
  jitterFactor: number;
  /** Global timeout for all retries in milliseconds (min 1000ms, max 30000ms) */
  timeoutMs: number;
}

/**
 * Default retry configuration values
 * @constant
 */
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxAttempts: 3,
  baseDelayMs: 100,
  maxDelayMs: 10000, 
  jitterFactor: 0.2,
  timeoutMs: 5000
};

/**
 * Loads and validates the retry configuration from app config
 * @returns {Promise<RetryConfig>} Validated retry configuration
 * @throws {ConfigValidationError} If configuration validation fails
 */
export const loadRetryConfig = async (): Promise<RetryConfig> => {
  const retryConfig = {
    ...DEFAULT_RETRY_CONFIG,
    ...config.retryService // Allow app config to override defaults
  };

  try {
    const validatedConfig = await validateConfig<RetryConfig>(
      retryConfig,
      {
        maxAttempts: (val: number) => val > 0 && val <= 10,
        baseDelayMs: (val: number) => val >= 100,
        maxDelayMs: (val: number) => val >= 1000 && val <= 30000,
        jitterFactor: (val: number) => val >= 0 && val <= 1,
        timeoutMs: (val: number) => val >= 1000 && val <= 30000,
      },
      'retry-service-config'
    );

    // Ensure timeout is less than max delay
    if (validatedConfig.timeoutMs > validatedConfig.maxDelayMs * validatedConfig.maxAttempts) {
      throw new Error(`timeoutMs (${validatedConfig.timeoutMs}) should be less than maxAttempts * maxDelayMs`);
    }

    __debug({
      pathName: '[retry.config] (loadRetryConfig)',
      message: 'Retry configuration loaded successfully',
      config: validatedConfig
    });

    return validatedConfig;
  } catch (error) {
    __debug({
      pathName: '[retry.config] (loadRetryConfig)',
      error: 'Failed to load retry configuration',
      details: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
};