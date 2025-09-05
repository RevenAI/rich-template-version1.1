import config from "@/config/appConfig";

/**
 * Node Logger Utility
 * 
 * Environment-aware logger for backend (Node.js) applications.
 * 
 * Features:
 * - Outputs color-coded messages in terminal using ANSI codes.
 * - Supports `debug`, `info`, `warn`, and `error` levels.
 * - Adds ISO timestamps to every log.
 * - Automatically disables `debug` and `info` logs in production.
 * - Formats and prints optional context objects clearly.
 * 
 * Usage:
 * 
 * ```ts
 * import { simpleLogger } from '@/utils/simpleLogger';
 * 
 * simpleLogger.debug('This is a debug message', { traceId: 'abc123' }); //dev mode only
 * simpleLogger.info('Server started successfully', { port: 3000 }); //dev mode only
 * simpleLogger.warn('High memory usage detected'); // dev and prod mode
 * simpleLogger.error('Database connection failed', { error: dbError }); //dev and prod mode
 * ```
 * 
 * Environment:
 * - Respects `process.env.NODE_ENV` to silence low-priority logs in production.
 * 
 * @module simpleLogger
 */
const isDevelopment = config.server.env === 'development';

type LogContext = Record<string, unknown>;

const formatContext = (context?: LogContext) => {
  if (!context || Object.keys(context).length === 0) return '';
  return JSON.stringify(context, null, 2);
};

const timestamp = () => new Date().toISOString();

const formatLabel = (label: string) => `[${label}]`;

const logWithLevel = (
  level: 'log' | 'info' | 'warn' | 'error',
  label: string,
  colorCode: string, // ANSI color code
  message: string,
  context?: LogContext
) => {
  const labelStyled = `\x1b[${colorCode}m${formatLabel(label)}\x1b[0m`;
  const time = timestamp();
  console[level](`${labelStyled} ${time} - ${message}`);
  if (context && Object.keys(context).length > 0) {
    console[level]('Context:', formatContext(context));
  }
};

export const simpleLogger = {
  debug: (message: string, context?: LogContext) => {
    if (isDevelopment) {
      logWithLevel('log', 'DEBUG', '34', message, context); // Blue
    }
  },
  info: (message: string, context?: LogContext) => {
    if (isDevelopment) {
      logWithLevel('info', 'INFO', '32', message, context); // Green
    }
  },
  warn: (message: string, context?: LogContext) => {
    logWithLevel('warn', 'WARN', '33', message, context); // Yellow
  },
  error: (message: string, context?: LogContext) => {
    logWithLevel('error', 'ERROR', '31', message, context); // Red
  },
};
