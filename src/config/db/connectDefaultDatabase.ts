import mongoose, { Connection, ConnectOptions } from 'mongoose';
import config from '@/config/appConfig';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import { logInDevMode } from '@/utils/helpers/common.helper';

// Constants
const SYSTEM_DB_URI: string | null = config.connection.systemDbURI || config.connection.devSystemDbURI;
const SYSTEM_DB: string | null = config.connection.systemDbName || config.connection.devSystemDbName;
const SYSTEM_DB_URI_DRIVER_CONFIG: string | null = config.connection.systemDbURIDriverConfig || config.connection.devSystemDbURIDriverConfig;

// Validate environment
const missing: string[] = [];
if (!SYSTEM_DB_URI) missing.push('SYSTEM_DB_URI');
if (!SYSTEM_DB) missing.push('SYSTEM_DB');
if (!SYSTEM_DB_URI_DRIVER_CONFIG) missing.push('SYSTEM_DB_URI_DRIVER_CONFIG');

if (missing.length) {
  console.error(`❌ Missing required config(s): ${missing.join(', ')}. Please check your environment variables or config file.`);
  process.exit(1);
}

// Utility: Get ISO timestamp
const getTimestamp = (): string => new Date().toISOString();
const separator: string = '................................';

type LogLevel = 'INFO' | 'ERROR' | 'WARN' | 'SUCCESS';

// Unified Logger
const logDbEvent = (message: string, level: LogLevel = 'INFO', error: Error | null = null): void => {
  const timestamp: string = getTimestamp();
  const dbName: string = SYSTEM_DB || 'unknown';
  const logMessage: string = `\n${separator}\n[${timestamp}] [${level}] [Database: ${dbName}] ${message}\n${separator}\n`;

  const colors: Record<LogLevel, string> = {
    INFO: '\x1b[36m',    // Cyan
    ERROR: '\x1b[31m',   // Red
    WARN: '\x1b[33m',    // Yellow
    SUCCESS: '\x1b[32m'  // Green
  };

  logInDevMode(`${colors[level] || ''}${logMessage}\x1b[0m`);

  const fullMessage: string = error
    ? `${logMessage}\nStack trace: ${error.stack}\n${separator}\n`
    : logMessage;

  eventsLoggerHelper(fullMessage, 'dbLogs.txt');
};

// Connection Event Hooks
const setupConnectionEvents = (connection: Connection): void => {
  connection.on('connected', () => {
    logDbEvent('MongoDB connection successfully established.', 'SUCCESS');
  });

  connection.on('error', (err: Error) => {
    logDbEvent(`MongoDB connection error: ${err.message}`, 'ERROR', err);
  });

  connection.on('disconnected', () => {
    logDbEvent('MongoDB connection lost.', 'WARN');
  });

  connection.on('reconnected', () => {
    logDbEvent('Reconnected to MongoDB successfully.', 'SUCCESS');
  });

  connection.on('close', () => {
    logDbEvent('MongoDB connection closed.', 'INFO');
  });
};

// Connect to Default DB
export const connectDefaultDatabase = async (): Promise<typeof mongoose> => {
  try {
    const fullUri: string = `${SYSTEM_DB_URI}/${SYSTEM_DB}?${SYSTEM_DB_URI_DRIVER_CONFIG}`;
    
    const options: ConnectOptions = {
      maxPoolSize: config.connection.maxPoolSize,
      minPoolSize: config.connection.minPoolSize,
      socketTimeoutMS: config.connection.socketTimeoutMS,
      connectTimeoutMS: config.connection.connectTimeoutMS,
      serverSelectionTimeoutMS: config.connection.serverSelectionTimeoutMS,
      heartbeatFrequencyMS: config.connection.heartbeatFrequencyMS,
      retryWrites: true,
      retryReads: true,
      appName: config.connection.appName,
      autoIndex: config.server.env !== 'production'
    };

    const connection: typeof mongoose = await mongoose.connect(fullUri, options);

    const isDev: boolean = config.server.env === 'development';
    logDbEvent(
      `Connected to MongoDB${isDev ? ` at ${fullUri}` : ''}`,
      'SUCCESS'
    );
    
    setupConnectionEvents(mongoose.connection);
    return connection;
  } catch (err) {
    const error = err as Error;
    logDbEvent(`Error connecting to MongoDB: ${error.message}`, 'ERROR', error);
    process.exit(1);
  }
};

// Graceful Shutdown
process.on('SIGINT', async () => {
  try {
    await mongoose.connection.close();
    logDbEvent('MongoDB default connection closed due to application termination.', 'INFO');
    process.exit(0);
  } catch (err) {
    const error = err as Error;
    logDbEvent('Error closing MongoDB default connection', 'ERROR', error);
    process.exit(1);
  }
});

export const getDefaultConnection = (): Connection => mongoose.connection;

export const disconnect = async (): Promise<void> => {
  await mongoose.connection.close();
};
