import 'dotenv/config';
import http from 'http';
import app from '@/app/app';
import { gracefulShutdown } from '@/middlewares/server/gracefulShutdown';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import config, { currentEnv } from '@/config/appConfig';
import { __debug } from '@/config/others/debuggingConfig';
import { AppError } from './utils/tools/appError';

const environment = currentEnv;

const rawPort = config.server.port;
const defaultPort = 4001;
const PORT = Number(rawPort) || defaultPort;

if (isNaN(PORT)) {
  throw AppError.InternalServerError('PORT must be a valid integer number'); 
}

if (PORT < 1024 || PORT > 65535) {
  throw AppError.InternalServerError('Port must be between 1024 and 65535');
}

if (defaultPort && !rawPort) {
  __debug(`App running on default PORT: ${defaultPort} - No PORT detected from .env`);
}

process.title = `picliq${environment || config.server.modeKey.dev}`.toUpperCase();

// Global error handler for uncaught exceptions
process.on('uncaughtException', async (err: Error) => {
  await eventsLoggerHelper({
    event: 'UNCAUGHT_EXCEPTION',
    error: err.message,
    stack: err.stack,
    severity: 'CRITICAL'
  }, 'server-errors.log');

  console.error('Uncaught Exception:', err);
  process.exit(1);
});

// Global promise rejection handler
process.on('unhandledRejection', async (reason: unknown, promise: Promise<unknown>) => {
  await eventsLoggerHelper({
    event: 'UNHANDLED_REJECTION',
    reason: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : null,
    severity: 'CRITICAL'
  }, 'server-errors.log');

  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Create HTTP server
const server = http.createServer(app);

// Start server
const startServer = async (): Promise<void> => {
  server.listen(PORT, '0.0.0.0', () => {
    const startupMessage = `Server ${process.pid} running on port ${PORT}`;
    
    eventsLoggerHelper({
      event: 'SERVER_START',
      message: startupMessage,
      pid: process.pid,
      environment: environment || 'development',
      host: process.env.HOST || 'localhost'
    }, 'server-startup.log').catch(console.error);
    
    console.log(startupMessage);
  });
};

// Configure server timeouts
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

// Graceful shutdown handlers
process.on('SIGINT', () => gracefulShutdown('SIGINT', server));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM', server));

// Start the application
startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});