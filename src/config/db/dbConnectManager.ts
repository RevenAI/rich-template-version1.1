import mongoose from 'mongoose';
import config, { isProdMode } from '@/config/appConfig';
import { registerModels } from '@/models';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import redisHelpers from '@/utils/helpers/redis.helper';
import setupConnectionEvents from '@/config/db/dbEventHandlers';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { formatString } from '@/utils/helpers/validations.helper';

interface ConnectionStats {
  businessId: string;
  createdAt: number;
  useCount: number;
  lastUsed: number;
}

interface CircuitBreaker {
  status: 'OPEN' | 'CLOSED' | 'HALF_OPEN';
  lastFailure: Date | null;
  failureCount: number;
}

interface ConnectionConfig {
  poolSize: number;
  timeout: number;
}

const dbURI = config.connection.systemDbURI || config.connection.devSystemDbURI;
const dbConnectConfig = config.connection.systemDbURIDriverConfig || config.connection.devSystemDbURIDriverConfig;

// Cache configuration
const CACHE_TTL = config.connection.modelCacheTTL || 86400; //24 hours default
const USE_REDIS = config.redis.enabled && isProdMode;

// Validate environment
const validateEnvironment = (): void => {
  if (!dbURI) {
    throw new Error('SYSTEM_DB_URI environment variable is required');
  }
  if (!dbURI.includes('mongodb://') && !dbURI.includes('mongodb+srv://')) {
    throw new Error('Invalid SYSTEM_DB_URI format - must start with mongodb:// or mongodb+srv://');
  }
};
validateEnvironment();

// Connection cache with enhanced tracking
const activeConnections = new Map<string, mongoose.Connection>();
const circuitBreakers = new Map<string, CircuitBreaker>();
const connectionUsageStats = new Map<number, ConnectionStats>(); //Changed to number for connection IDs

// Constants
const MAX_CONNECTION_USES = config.connection.maxUses || 100;
const MAX_CONNECTION_LIFETIME_MS = config.connection.maxLifetime || 3600000;
const CONNECTION_CLEANUP_INTERVAL = config.connection.cleanUpInterval || 300000;

// Enhanced logging with security redaction
export const logConnectionEvent = async (
  businessId: string | null,
  event: string,
  message: string,
  level: string = 'INFO',
  details: Record<string, unknown> = {}
): Promise<void> => {
  const redactedDetails = JSON.parse(JSON.stringify(details));
  if (redactedDetails.uri) {
    redactedDetails.uri = redactedDetails.uri.replace(/\/\/.*@/, '//<credentials>@');
  }

  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] [${level}] [${businessId || 'SYSTEM'}] [${event}]: ${message}`;
  
  await eventsLoggerHelper(
    Object.keys(redactedDetails).length > 0 
      ? `${logMessage}\n${JSON.stringify(redactedDetails)}` 
      : logMessage, 
    config.logging.dbFile
  );

  // Also cache important events in Redis
  if (USE_REDIS && businessId && ['ERROR', 'WARN', 'RECYCLE'].includes(level)) {
    const cacheKey = `conn:logs:${businessId}:${Date.now()}`;
    await redisHelpers.setToRedis(
      cacheKey, 
      { event, message, level, details: redactedDetails },
      3600 // 1 hour TTL for logs
    ).catch(() => {}); // Fail silently for logs
  }
};

// Connection recycler function
function startConnectionRecycler(): void {
  const interval = setInterval(async () => {
    const now = Date.now();
    for (const [businessId, conn] of activeConnections) {
      const stats = conn.id ? connectionUsageStats.get(conn.id) : undefined;
      
      if (!stats) {
        await conn.close().catch(() => {});
        activeConnections.delete(businessId);
        continue;
      }

      if ((now - stats.createdAt > MAX_CONNECTION_LIFETIME_MS) || 
          (stats.useCount > MAX_CONNECTION_USES)) {
        await logConnectionEvent(
          businessId, 
          'RECYCLE', 
          `Recycling connection (age: ${now - stats.createdAt}ms, uses: ${stats.useCount})`,
          'INFO'
        );
        
        try {
          await conn.close();
          activeConnections.delete(businessId);
          if (conn.id) {
            connectionUsageStats.delete(conn.id);
          }
          
          // Clear related Redis cache when recycling
          if (USE_REDIS) {
            await redisHelpers.deleteFromRedisByPattern(`conn:${businessId}:*`);
          }
        } catch (err) {
          await logConnectionEvent(
            businessId,
            'RECYCLE',
            'Failed to close connection',
            'ERROR',
            { error: (err as Error).message }
          );
        }
      }
    }
  }, CONNECTION_CLEANUP_INTERVAL);

  // Cleanup on process exit
  const shutdown = async () => {
    clearInterval(interval);
    await shutdownConnections();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

// Connection factory with enhanced security and caching
const createBusinessConnection = async (businessId: string, attempt: number = 1): Promise<mongoose.Connection> => {
  const normalizedId = businessId.toLowerCase();
  const fullDbURI = `${dbURI}/${normalizedId}?${dbConnectConfig || ''}`;
  
  try {
    // Check Redis cache first for connection details
    const cacheKey = `conn:config:${normalizedId}`;
    let cachedConfig: ConnectionConfig | null = null;

    if (USE_REDIS) {
      const cached = await redisHelpers.getFromRedis<ConnectionConfig | string>(cacheKey);
      cachedConfig = typeof cached === 'object' ? cached : null;
    }

    await logConnectionEvent(normalizedId, 'CONNECTION', `Attempt ${attempt}`, 'CONNECTING', {
      uri: fullDbURI,
      cached: !!cachedConfig
    });
    
    const connection = await mongoose.createConnection(fullDbURI, {
      maxPoolSize: cachedConfig?.poolSize ?? config.connection.maxPoolSize ?? 5,
      minPoolSize: config.connection.minPoolSize || 1,
      socketTimeoutMS: cachedConfig?.timeout ?? config.connection.socketTimeoutMS ?? 10000,
      connectTimeoutMS: config.connection.connectTimeoutMS || 10000,
      serverSelectionTimeoutMS: config.connection.serverSelectionTimeoutMS || 5000,
      heartbeatFrequencyMS: config.connection.heartbeatFrequencyMS || 10000,
      maxIdleTimeMS: config.connection.maxIdleTimeMS || 30000,
      retryWrites: true,
      retryReads: true,
      appName: `${config.connection.appName}-${normalizedId}`,
      autoIndex: !isProdMode
    });

    // Cache successful connection parameters
    if (USE_REDIS && attempt === 1) {
      await redisHelpers.setToRedis(cacheKey, {
        poolSize: config.connection.maxPoolSize || 5,
        timeout: config.connection.socketTimeoutMS || 10000
      }, CACHE_TTL).catch(() => {}); // Fail silently
    }

    await new Promise<void>((resolve, reject) => {
      connection.on('connected', resolve);
      connection.on('error', reject);
      setTimeout(() => reject(new Error('Connection timeout')), 10000);
    });

    if (!connection.db) {
      throw new Error('Database connection not established');
    }

    const actualDbName = connection.db.databaseName;
    if (!actualDbName.includes(normalizedId)) {
      throw new Error(`Database routing mismatch: Expected ${normalizedId}, got ${actualDbName}`);
    }

    await connection.db.command({ ping: 1 });
    simpleLogger.debug('[DB Manager]', {
      message: `✅ Connected successfully to ${connection.db?.databaseName}`,
      businessId: normalizedId,
      dbURI: fullDbURI,
      normalizedId,
      readyState: connection.readyState,
      dbName: connection.db?.databaseName,
      fullDbURI,
      rawBusinessId: businessId
    });

    try {
      await registerModels(connection);
      
      // Cache model registration
      if (USE_REDIS) {
        await redisHelpers.setToRedis(
          `conn:models:${normalizedId}`, 
          { status: 'registered', timestamp: Date.now() },
          CACHE_TTL
        ).catch(() => {});
      }
    } catch (modelErr) {
      await logConnectionEvent(normalizedId, 'MODELS', 'Model registration failed', 'ERROR', {
        error: (modelErr as Error).message,
        stack: (modelErr as Error).stack
      });
      throw new Error(`Model registration failed for ${normalizedId}: ${(modelErr as Error).message}`);
    }
    
    setupConnectionEvents({
      connection,
      businessName: normalizedId,
      activeConnections
    });
    
    if (connection.id) {
      connectionUsageStats.set(connection.id, {
        businessId: normalizedId,
        createdAt: Date.now(),
        useCount: 0,
        lastUsed: Date.now()
      });
    }

    return connection;

  } catch (error) {
    if (attempt < config.connection.retryAttempts) {
      const delay = Math.min(
        config.connection.initialRetryDelay * Math.pow(2, attempt - 1),
        config.connection.maxRetryDelay
      );
      await new Promise(resolve => setTimeout(resolve, delay));
      return createBusinessConnection(businessId, attempt + 1);
    }
    throw error;
  }
};

const shutdownConnections = async (): Promise<void> => {
  await Promise.all(
    Array.from(activeConnections.values()).map(async (conn) => {
      try {
        await conn.close();
        if (conn.id) {
          connectionUsageStats.delete(conn.id);
        }
        
        // Clear Redis cache on shutdown
        if (USE_REDIS) {
          const stats = conn.id ? connectionUsageStats.get(conn.id) : undefined;
          if (stats) {
            await redisHelpers.deleteFromRedisByPattern(`conn:${stats.businessId}:*`);
          }
        }
      } catch (error) {
        await logConnectionEvent(null, 'SHUTDOWN', 'Error closing connection', 'ERROR', {
          error: (error as Error).message
        });
      }
    })
  );
  activeConnections.clear();
};

export const dbManager = {
  getBusinessDbConnection: async (businessId: string): Promise<mongoose.Connection> => {
    const normalizedId = formatString(businessId, 3);
    
    if (!config.business.regex.test(normalizedId)) {
      await logConnectionEvent(normalizedId, 'VALIDATION', 'Invalid business identifier', 'ERROR');
      throw new Error(`Invalid business identifier: ${normalizedId}`);
    }

    // Circuit breaker check
    const breaker = circuitBreakers.get(normalizedId);
    if (breaker?.status === 'OPEN') {
      throw new Error(`Service temporarily unavailable for ${normalizedId}`);
    }

    // Check for valid cached connection
    if (activeConnections.has(normalizedId)) {
      const conn = activeConnections.get(normalizedId);
      const stats = conn?.id ? connectionUsageStats.get(conn.id) : undefined;
      
      if (conn && conn.readyState === 1 && 
          stats && stats.useCount < MAX_CONNECTION_USES && 
          (Date.now() - stats.createdAt) < MAX_CONNECTION_LIFETIME_MS) {
        stats.useCount++;
        stats.lastUsed = Date.now();
        return conn;
      }
      
      if (conn) {
        await conn.close();
        if (conn.id) {
          connectionUsageStats.delete(conn.id);
        }
      }
      activeConnections.delete(normalizedId);
    }

    try {
      const connection = await createBusinessConnection(normalizedId);
      activeConnections.set(normalizedId, connection);
      
      circuitBreakers.set(normalizedId, {
        status: 'CLOSED',
        lastFailure: null,
        failureCount: 0
      });

      return connection;
    } catch (error) {
      const breaker = circuitBreakers.get(normalizedId) || {
        status: 'CLOSED',
        lastFailure: null,
        failureCount: 0
      };
      breaker.failureCount++;
      breaker.lastFailure = new Date();
      
      if (breaker.failureCount >= config.circuitBreaker.failureThreshold) {
        breaker.status = 'OPEN';
        setTimeout(() => {
          breaker.status = 'HALF_OPEN';
          circuitBreakers.set(normalizedId, breaker);
        }, config.circuitBreaker.resetTimeout);
      }
      
      throw error;
    }
  },

  validateBusinessConnection: async (connection: mongoose.Connection, expectedBusinessId: string): Promise<boolean> => {
    const normalizedId = formatString(expectedBusinessId, 3);
    const stats = connection.id ? connectionUsageStats.get(connection.id) : undefined;
    
    if (!stats || stats.businessId !== normalizedId) {
      throw new Error('Connection business validation failed');
    }
    
    if (!connection.db) {
      throw new Error('Database connection not available');
    }
    
    const actualDbName = connection.db.databaseName;
    if (!actualDbName.includes(normalizedId)) {
      throw new Error('Database name validation failed');
    }
    
    return true;
  },

  getActiveBusinessIds: (): string[] => {
    return Array.from(activeConnections.keys());
  },

  shutdownConnections,
  startConnectionRecycler,
  logConnectionEvent
};

// Start the connection recycler when this module loads
startConnectionRecycler();
