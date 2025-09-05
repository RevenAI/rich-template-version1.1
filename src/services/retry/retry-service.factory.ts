import { RetryService } from '@/services/retry/retry.service';
import { loadRetryConfig } from '@/config/retry/retryConfig';
import { __debug } from '@/config/others/debuggingConfig';
import { AppError } from '@/utils/tools/appError';
import config from '@/config/appConfig';

let retryServiceInstance: RetryService | null = null;

/**
 * Gets or creates a singleton instance of RetryService
 * @returns {Promise<RetryService>} The RetryService instance
 * @throws {AppError} If service initialization fails
 */
export const getRetryService = async (): Promise<RetryService> => {
  if (!retryServiceInstance) {
    try {
      const retryConfig = await loadRetryConfig();
      
      retryServiceInstance = new RetryService({
        ...retryConfig,
        logFile: config.logging.retryLogPath,
      });

      __debug({
        pathName: '[retry-service.factory] (getRetryService)',
        message: 'Retry service initialized successfully',
        config: {
          ...retryConfig,
          logFile: '***redacted***' // Security: don't log full paths
        }
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      __debug({
        pathName: '[retry-service.factory] (getRetryService)',
        error: 'Failed to initialize retry service',
        details: errorMessage
      });

      throw AppError.InternalServerError(
        `Failed to initialize retry service: ${errorMessage}`);
    }
  }
  return retryServiceInstance;
};