import dotenv from 'dotenv';
import mongoose from 'mongoose';
import config from '@/config/appConfig'

dotenv.config();

const shutdownTimeout = config.server.shutdownTimeout;

export const gracefulShutdown = async (signal: NodeJS.Signals, server: import('http').Server) => {
  console.log(`\nReceived ${signal}, shutting down gracefully...`);

  server.close(async () => {
    console.log('HTTP server closed - no new connections accepted');

    try {
      // Check and close the default MongoDB connection if open
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.close();
        console.log('Default MongoDB connection closed');
      }

      process.exit(0);
    } catch (err) {
      console.error('Error during shutdown:', err);
      process.exit(1);
    }
  });

  // Force shutdown if timeout is reached
  setTimeout(() => {
    console.error(`\nFORCE SHUTDOWN after ${shutdownTimeout}ms timeout`);
    process.exit(1);
  }, shutdownTimeout);
};
