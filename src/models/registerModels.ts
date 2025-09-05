import mongoose, { Connection, Schema } from 'mongoose';
import config, { currentEnv, isProdMode } from '../config/appConfig';
import { lg, __debug } from '@/config/others/debuggingConfig';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';

interface ModelDefinition {
    name: string;
    schema: Schema;
}

interface RegisterOptions {
    force?: boolean;
}

interface LogContext extends Record<string, unknown> {
  action: string;
  environment: string;
  dbName: string;
  modelName?: string;
  status?: string;
  error?: string;
  stack?: string;
  severity?: string;
}

const allowDebugging = lg.log_in_model.register_model;
const logFileName = 'model-registration.log';

/**
 * Registers all models with the provided Mongoose connection
 * @param connection - Mongoose connection instance
 * @param options - Configuration options
 * @param options.force - Whether to force re-registration of existing models
 * @throws {Error} If invalid connection is provided or model registration fails
 */
export async function registerModels(
    connection: Connection,
    options: RegisterOptions = { force: false }
): Promise<void> {
    const { force = false } = options;
    const logContext: LogContext = {
        action: 'MODEL_REGISTRATION',
        environment: currentEnv || config.server.modeKey.dev,
        dbName: connection?.name || 'unknown'
    };

    // Validate connection
    if (!connection || typeof connection.model !== 'function') {
        const error = new Error('Invalid mongoose connection provided');
        if (isProdMode) {
            await eventsLoggerHelper({
                ...logContext,
                error: error.message,
                severity: 'CRITICAL'
            }, logFileName);
        }
        throw error;
    }

    // Check connection state
    if (connection.readyState !== 1) {
        const error = new Error(`Connection not ready (state: ${connection.readyState})`);
        if (isProdMode) {
            await eventsLoggerHelper({
                ...logContext,
                error: error.message,
                severity: 'WARNING'
            }, logFileName);
        }
        throw error;
    }

    // Dynamic import for better tree-shaking
    const schemaModule: ModelDefinition[] = await import('@/models/Schema.module').then(m => m.default || m);

    try {
        // Process models in parallel for better performance
        await Promise.all(schemaModule.map(async ({ name, schema }) => {
            const modelLogContext: LogContext = {
                ...logContext,
                modelName: name,
                status: 'ATTEMPTING_REGISTRATION'
            };

            try {
                // Enhanced schema validation
                if (!schema) {
                    throw new Error(`Missing schema for model ${name}`);
                }
                if (!(schema instanceof mongoose.Schema)) {
                    throw new Error(`Invalid schema type for ${name}. Expected Mongoose Schema, got ${typeof schema}`);
                }

                // Handle existing models
                if (connection.modelNames().includes(name)) {
                    if (force) {
                        connection.deleteModel(name);
                        delete connection.collections[name.toLowerCase()];
                        modelLogContext.status = 'FORCE_REREGISTER';
                    } else {
                        modelLogContext.status = 'SKIPPED_ALREADY_EXISTS';
                        if (isProdMode) await eventsLoggerHelper(modelLogContext, logFileName);
                        if (allowDebugging) __debug(`[MODEL] Skipped: ${name} (already registered)`);
                        return;
                    }
                }

                // Register the model
                connection.model(name, schema);
                
                modelLogContext.status = 'REGISTERED';
                if (isProdMode) await eventsLoggerHelper(modelLogContext, logFileName);
                
                if (allowDebugging) {
                    __debug(`[MODEL] Registered: ${name}`);
                }

            } catch (error: unknown) {
                const err = error as Error;
                modelLogContext.status = 'FAILED';
                modelLogContext.error = err.message;
                modelLogContext.stack = err.stack;
                modelLogContext.severity = 'ERROR';
                
                if (isProdMode) await eventsLoggerHelper(modelLogContext, logFileName);
                
                if (allowDebugging) {
                    __debug({name: `[MODEL] Failed to register ${name}:`, errorMessage: err.message});
                }
                
                // Throw original error to preserve stack trace
                err.message = `Failed to register model ${name}: ${err.message}`;
                throw err;
            }
        }));

    } catch (error: unknown) {
        const err = error as Error;
        // Handle any uncaught errors in the registration process
        await eventsLoggerHelper({
            ...logContext,
            error: 'Model registration failed',
            details: err.message,
            stack: err.stack,
            severity: 'CRITICAL'
        }, logFileName);
        
        throw err;
    }
}

export default registerModels;
