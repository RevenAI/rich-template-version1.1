import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import config from '@/config/appConfig';
import { Connection } from 'mongoose';
import { logInDevMode } from '@/utils/helpers/common.helper';

interface ConnectionMetadata {
    createdAt: Date;
    lastActive: Date;
    business: string;
    reconnectAttempts: number;
    operationCount: number;
    totalLatency: number;
}

const connectionMetadata = new WeakMap<Connection, ConnectionMetadata>();

// Sanitize sensitive info
const sanitize = (str: string): string => str.replace(/(password|authSource)=[^&]*/g, '$1=***');

interface SetupConnectionEventsOptions {
    connection: Connection;
    businessName: string;
    activeConnections: Map<string, Connection>;
}

export default function setupConnectionEvents({
    connection,
    businessName,
    activeConnections
}: SetupConnectionEventsOptions): void {
    // Input validation
    if (!connection || typeof connection.on !== 'function') throw new Error('Invalid connection');
    if (!config.business.regex.test(businessName)) throw new Error(`Invalid business name: ${businessName}`);
    if (!(activeConnections instanceof Map)) throw new Error('activeConnections must be a Map');

    // Initialize metadata
    connectionMetadata.set(connection, {
        createdAt: new Date(),
        lastActive: new Date(),
        business: businessName,
        reconnectAttempts: 0,
        operationCount: 0,
        totalLatency: 0
    });

    // Unified logging
    const log = (
        event: string,
        message: string,
        level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS' | 'DEBUG' = 'INFO',
        details: string = ''
    ): void => {
        const meta = connectionMetadata.get(connection);
        if (meta) {
            meta.lastActive = new Date();
        }

        const timestamp = new Date().toISOString();
        const logMessage = `[${timestamp}] [${level}] [${businessName}] [${event}]: ${message}`;

        // Development console logging
        if (config.server.env === 'development') {
            const colors = {
                INFO: '\x1b[36m',
                WARN: '\x1b[33m',
                ERROR: '\x1b[31m',
                SUCCESS: '\x1b[32m',
                DEBUG: '\x1b[35m'
            };
            logInDevMode(`${colors[level] || ''}${logMessage}\x1b[0m`);
            if (details) logInDevMode(`\x1b[90m${sanitize(details)}\x1b[0m`);
        }

        // File logging
        eventsLoggerHelper(`${logMessage}\n${sanitize(details)}`, config.logging.dbFile);
    };

    // --- Event Handlers ---

    // Lifecycle Events
    connection.on('connecting', () => log('CONNECTING', 'Establishing connection'));

   // connection.on('connected', () => {
   //     const server = connection.db?.serverConfig?.description || {};
   //     log(
   //         'CONNECTED',
   //         'Database connection established',
   //         'SUCCESS',
   //         `Version: ${server.version || 'unknown'}\n` +
   //         `Hosts: ${server.hosts?.join(', ') || 'unknown'}\n` +
   //         `Type: ${server.type || 'unknown'}`
   //     );
   // });

    connection.on('connected', async () => {
      if (!connection.db) {
        log('CONNECTED', 'Connection established but no DB instance found', 'WARN');
        return;
      }
      
      try {
        const admin = connection.db.admin();
        const info = await admin.command({ buildInfo: 1 });
        log(
          'CONNECTED',
          'Database connection established',
          'SUCCESS',
          `Version: ${info.version}\n` +
          `GitVersion: ${info.gitVersion}`
        );
      } catch (err) {
        log('CONNECTED', 'Database connected, but failed to fetch server info', 'WARN');
      }
    });  

    connection.on('disconnected', () => {
        const meta = connectionMetadata.get(connection);
        const uptime = meta ? (new Date().getTime() - meta.createdAt.getTime()) / 1000 : 0;
        log('DISCONNECTED', 'Connection lost', 'WARN', `Uptime: ${uptime.toFixed(2)}s`);
    });

    // Pool Monitoring
    const pool = (connection as any).getClient()?.topology?.s?.pool;
    if (pool) {
        pool.on('connectionCreated', () => log('POOL', 'New connection created', 'DEBUG'));
        pool.on('connectionClosed', () => log('POOL', 'Connection closed', 'DEBUG'));
    }

    // Operation Tracking
    connection.on('operationStarted', (event: any) => {
        event.$startTime = Date.now();
    });

    connection.on('operationSucceeded', (event: any) => {
        const meta = connectionMetadata.get(connection);
        if (meta) {
            meta.operationCount++;
            meta.totalLatency += Date.now() - event.$startTime;
        }
    });

    // Error Handling
    connection.on('error', (error: any) => {
        const isFatal = error.errorLabels?.includes('FatalError') || [11600, 211].includes(error.code);
        log(
            'ERROR',
            `${isFatal ? 'FATAL ' : ''}${error.name}`,
            isFatal ? 'ERROR' : 'WARN',
            `Code: ${error.code || 'none'}\n` +
            `Message: ${error.message}\n` +
            `Labels: ${error.errorLabels?.join(', ') || 'none'}`
        );

        if (isFatal) {
            connection.close().catch(() => {});
            activeConnections.delete(businessName);
        }
    });

    // Additional useful events
    connection.on('reconnected', () => {
        log('RECONNECTED', 'Connection reestablished', 'SUCCESS');
    });

    connection.on('close', () => {
        log('CLOSED', 'Connection closed', 'INFO');
    });

    connection.on('fullsetup', () => {
        log('FULLSETUP', 'Replica set connection established', 'DEBUG');
    });
}