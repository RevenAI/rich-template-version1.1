import { createClient, RedisClientType } from 'redis';
import { getRetryService } from '@/services/retry/retry-service.factory';
import { RetryService } from '@/services/retry/retry.service';
import { AppError } from '@/utils/tools/appError';
import { __debug } from '@/config/others/debuggingConfig';
import { getRedisUrl } from '@/config/memory/getRedisURL';
import fs from 'fs';
import path from 'path';

// Ensure logs directory exists
const ensureLogsDirectory = () => {
  const logDir = path.join(process.cwd(), 'src', 'logs', 'logs');
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
    __debug(`Created log directory at ${logDir}`);
  }
};

// Initialize logs directory
ensureLogsDirectory();

const redisUrl = getRedisUrl();

/**
 * A robust Redis client wrapper with built-in connection management, retry logic, and graceful shutdown handling.
 */
class RedisClientWrapper {
  private client: RedisClientType;
  private retryService: Promise<RetryService>;
  private static instance: RedisClientWrapper;
  private connectionAttempts = 0;
  private readonly MAX_CONNECTION_ATTEMPTS = 3;

  private constructor() {
    this.client = createClient({
      url: redisUrl,
      socket: {
        connectTimeout: 5000,
        reconnectStrategy: (retries: number) => {
          this.connectionAttempts++;
          if (retries > this.MAX_CONNECTION_ATTEMPTS) {
            __debug('Max Redis reconnection attempts reached');
            return new Error('Max reconnection attempts reached');
          }
          return Math.min(retries * 1000, 3000);
        }
      }
    }) as RedisClientType;

    this.retryService = getRetryService();
    this.setupEventHandlers();
  }

  public static getInstance(): RedisClientWrapper {
    if (!RedisClientWrapper.instance) {
      RedisClientWrapper.instance = new RedisClientWrapper();
    }
    return RedisClientWrapper.instance;
  }

  /**
   * Checks if Redis is ready with timeout
   */
  public async isReady(timeoutMs = 10000): Promise<boolean> {
    try {
      if (this.client.isReady) return true;

      const timeout = new Promise<boolean>((_, reject) => 
        setTimeout(() => reject(new Error('Redis readiness check timeout')), timeoutMs)
      );

      return await Promise.race([
        this.ensureConnection().then(() => true),
        timeout
      ]);
    } catch (error) {
      __debug(`Redis readiness check failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  private async ensureConnection(): Promise<void> {
    if (this.client.isReady) return;

    try {
      const retry = await this.retryService;
      await retry.executeWithRetry(
        async () => {
          if (!this.client.isOpen) {
            await this.client.connect();
          }
        },
        { 
          operation: 'redis-connection',
          maxAttempts: this.MAX_CONNECTION_ATTEMPTS
        }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Connection failed';
      throw AppError.ServiceUnavailable(`Redis connection failed: ${message}`);
    }
  }

  public async executeCommand<T>(command: string, ...args: any[]): Promise<T> {
    if (!await this.isReady()) {
      throw AppError.ServiceUnavailable('Redis is not ready to accept commands');
    }

    try {
      const retry = await this.retryService;
      return await retry.executeWithRetry(
        async () => {
          // @ts-ignore - Dynamic command handling
          const result = await this.client[command](...args);
          return result as T;
        },
        { 
          operation: 'redis-command',
          command,
          args: args.length > 0 ? args : undefined,
          maxAttempts: 2
        }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Command failed';
      throw AppError.ServiceUnavailable(`Redis command failed: ${message}`);
    }
  }

  public async disconnect(): Promise<void> {
    if (this.client.isOpen) {
      try {
        await this.client.quit();
        __debug('Redis disconnected gracefully');
      } catch (error) {
        __debug({
          message: 'Redis disconnection error:',
          error: error instanceof Error ? error.message : String(error)
        });
        throw error;
      }
    }
  }

  private setupEventHandlers(): void {
    this.client.on('error', (err) => {
      __debug(`Redis Client Error: ${err.message}`);
    });

    this.client.on('connect', () => {
      __debug('Redis Client: Connected');
      this.connectionAttempts = 0;
    });

    this.client.on('reconnecting', () => {
      __debug(`Redis Client: Reconnecting (attempt ${this.connectionAttempts + 1})`);
    });

    this.client.on('ready', () => {
      __debug('Redis Client: Ready');
    });

    this.client.on('end', () => {
      __debug('Redis Client: Disconnected');
    });
  }

  /**
   * Health check with detailed status
   */
  public async healthCheck(): Promise<{
    status: 'ready' | 'connecting' | 'reconnecting' | 'end' | 'error';
    connectionAttempts: number;
    lastError?: string;
  }> {
    try {
      await this.isReady();
      return {
        status: 'ready',
        connectionAttempts: this.connectionAttempts
      };
    } catch (error) {
      return {
        status: this.client.isOpen ? 'reconnecting' : 'error',
        connectionAttempts: this.connectionAttempts,
        lastError: error instanceof Error ? error.message : String(error)
      };
    }
  }
}

const redisWrapper = RedisClientWrapper.getInstance();

const shutdownHandler = async () => {
  try {
    __debug('Shutting down Redis connection...');
    await redisWrapper.disconnect();
    process.exit(0);
  } catch (error) {
    __debug({
      message: 'Shutdown error:',
      error: error instanceof Error ? error.message : String(error)
    });
    process.exit(1);
  }
};

process.on('SIGTERM', shutdownHandler);
process.on('SIGINT', shutdownHandler);

// Initialize connection immediately but don't block startup
redisWrapper.isReady()
  .then(ready => {
    if (ready) {
      __debug('Redis connection established during startup');
    } else {
      __debug('Redis connection not ready during startup - will retry on demand');
    }
  })
  .catch(error => {
    __debug(`Redis startup check failed: ${error instanceof Error ? error.message : String(error)}`);
  });

export default redisWrapper;