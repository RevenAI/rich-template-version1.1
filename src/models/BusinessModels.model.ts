import Business from '@/models/SYSTEM-DB/Business.model';
import { setToRedis, getFromRedis, deleteFromRedis } from '@/utils/helpers/redis.helper';
import { lg, __debug } from '@/config/others/debuggingConfig';
import { Model, Connection, Types } from 'mongoose';
import { AppError } from '@/utils/tools/appError';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import config from '@/config/appConfig';
import { toObjectId } from '@/utils/tools/idConverter';
import schemaModule from '@/models/Schema.module';
import { Request } from 'express';

const allowDebugging = lg.log_in_model.business_model;

// Explicit connection state types
type ConnectionState = 0 | 1 | 2 | 3 | 99;
export const STATES = {
  disconnected: 0 as ConnectionState,
  connected: 1 as ConnectionState,
  connecting: 2 as ConnectionState,
  disconnecting: 3 as ConnectionState,
  uninitialized: 99 as ConnectionState
};

// Constants
const MODEL_CACHE_TTL = config.connection.modelCacheTTL;
const DB_CONNECTION_RETRY_DELAY = config.connection.dbConnRetryDelay;
const MAX_CACHE_SIZE = config.connection.modelMaxCacheSizeInMemory;

// Types
export interface CacheOptions {
  allowPartial?: boolean;
  ignoreCache?: boolean;
}

export interface ModelResult<T = any> {
  models: Record<string, Model<T>> | Model<T>;
  missing: string[];
  businessObjId: Types.ObjectId;
}

export interface ModelInfo {
  modelName: string;
  collectionName: string;
}

//export type WithBase<T> = T & { __v?: number };
export type WithBase<T> = T & { 
  __v?: number;
  _id?: Types.ObjectId;
  id?: string;
  [key: string]: any;
};

// In-memory cache as fallback (limited size)
const modelCache = new Map<string, Model<any>>();

/**
 * Clears the in-memory cache when it reaches maximum size
 */
const cleanCacheIfNeeded = (): void => {
  if (modelCache.size >= MAX_CACHE_SIZE) {
    modelCache.clear();
  }
};

// Enhanced Redis getter with proper type checking
const getFromRedisSafely = async (key: string): Promise<string | null> => {
  try {
    const data = await getFromRedis(key);
    
    if (allowDebugging) {
      __debug({
        pathName: '[Redis Debug - BusinessModel.model] (getFromRedisSafely)',
        key,
        rawData: data,
        typeofData: typeof data
      });
    }
    
    return data;
  } catch (err) {
    console.error('Redis get error:', err);
    return null;
  }
};

// Enhanced Redis setter
const setToRedisSafely = async (key: string, value: any, ttl: number): Promise<void> => {
  try {
    const serialized = serializeForRedis(value);
    await setToRedis(key, serialized, ttl);
  } catch (err) {
    if (allowDebugging) {
      __debug({log: 'Redis set error:', err});
    }
  }
};

const serializeForRedis = (data: any): string => {
  try {
    if (typeof data === 'string') return data;
    return JSON.stringify(data);
  } catch (err) {
    if (allowDebugging) {
      __debug({log: '[BusinessModel.model] Serialization error:', err});
    }
    throw new Error('Failed to serialize data for Redis');
  }
};

const deserializeFromRedis = (data: any): ModelInfo | null => {
  if (!data) return null;
  if (typeof data === 'object') return data as ModelInfo;
  try {
    if (data === '[object Object]') return null;
    return JSON.parse(data) as ModelInfo;
  } catch (err) {
    if (allowDebugging) {
      __debug({
        log: '[BusinessModel.model] Deserialization error:',
        error: err,
        inputData: data,
        typeofData: typeof data
      });
    }
    return null;
  }
};

// Tenant-aware model caching
const getCachedModel = async <T = any>(
  cacheKey: string, 
  dbConnection: Connection
): Promise<Model<T> | null> => {
  // First check in-memory cache for full model
  const memoryCached = modelCache.get(cacheKey);
  if (memoryCached) {
    if (allowDebugging) {
      __debug({
        pathName: '[Cache - BusinessModel.model] (getCachedModel - memory hit)',
        cacheKey,
        source: 'memory'
      });
    }
    return memoryCached as Model<T>;
  }

  // Try Redis for basic model info
  try {
    const cachedData = await getFromRedisSafely(cacheKey);
    const modelInfo = deserializeFromRedis(cachedData);
    
    if (!modelInfo) return null;

    if (allowDebugging) {
      __debug({
        pathName: '[Cache - BusinessModel.model] (getCachedModel - redis hit)',
        cacheKey,
        modelInfo,
        source: 'redis'
      });
    }

    const model = dbConnection.model(modelInfo.modelName) as Model<T>;
    if (!model) {
      if (allowDebugging) {
        __debug(`[BusinessModel.model] - Model ${modelInfo.modelName} not found in tenant DB`);
      }
      return null;
    }

    // Cache the full model in memory
    modelCache.set(cacheKey, model);
    return model;

  } catch (err) {
    if (allowDebugging) {
      __debug({
        pathName: '[Cache - BusinessModel] (getCachedModel - error)',
        cacheKey,
        error: (err as Error).message
      });
    }
    return null;
  }
};

const setCachedModel = async <T = any>(
  cacheKey: string, 
  model: Model<T>
): Promise<void> => {
  if (!model || !model.modelName || !model.collection) {
    console.error('Invalid model provided for caching:', model);
    return;
  }

  const modelInfo: ModelInfo = {
    modelName: model.modelName,
    collectionName: model.collection.name
  };

  try {
    await setToRedisSafely(cacheKey, modelInfo, MODEL_CACHE_TTL);
    modelCache.set(cacheKey, model);
    cleanCacheIfNeeded();
  } catch (err) {
    if (allowDebugging) {
      __debug({log: 'Cache set error:', err});
    }
  }
};

/**
 * Validates the request object and required parameters
 */
const validateInputs = async (req: any, modelNames: string | string[]): Promise<void> => {
  if (!req || typeof req !== 'object') {
    await eventsLoggerHelper('[getBusinessModels] Invalid request object provided', 'modelErrors.txt');
    throw AppError.BadRequest('Invalid request object');
  }

  if (!modelNames || (Array.isArray(modelNames) && modelNames.length === 0)) {
    await eventsLoggerHelper('[getBusinessModels] No model names provided', 'modelErrors.txt');
    throw AppError.BadRequest('No model names provided');
  }

  const names = Array.isArray(modelNames) ? modelNames : [modelNames];
  if (names.some(name => typeof name !== 'string' || !name.trim())) {
    await eventsLoggerHelper(
      `[getBusinessModels] Invalid model name(s): ${JSON.stringify(modelNames)}`, 
      'modelErrors.txt'
    );
    throw AppError.BadRequest('Invalid model name(s)');
  }
};

/**
 * Validates business context and retrieves business ID
 */
const validateBusinessContext = async (req: any): Promise<string> => {
  const businessId = req.businessContext?.id;
  if (!businessId) {
    await eventsLoggerHelper('[getBusinessModels] Missing business context on request', 'modelErrors.txt');
    throw AppError.Unauthorized(logEnvBasedMsg(
      'Missing business context',
      'Access denied: Business not identified'
    ));
  }
  return businessId;
};

/**
 * Retrieves business from system database
 */
const getBusinessFromSystemDB = async (businessId: string): Promise<any> => {
  const business = await Business.findOne({ slug: businessId }).select('_id').lean({_id: Types.ObjectId});
  if (!business) {
    const msg = `[getBusinessModels] Business not found for subdomain: ${businessId}`;
    await eventsLoggerHelper(msg, 'modelErrors.txt');
    throw AppError.NotFound(logEnvBasedMsg(
      'Business not found',
      'No matching business found in system database'
    ));
  }
  return business;
};

/**
 * Validates the business database connection
 */
const validateDBConnection = async (db: Connection, businessId: string): Promise<void> => {
  if (!db) {
    await eventsLoggerHelper(
      `[getBusinessModels] No DB attached for business: ${businessId}`, 
      'modelErrors.txt'
    );
    throw AppError.InternalServerError('Business database not attached to request');
  }

  if (db.readyState !== STATES.connected) {
    if (db.readyState === STATES.connecting) {
      await new Promise(resolve => setTimeout(resolve, DB_CONNECTION_RETRY_DELAY));
      if (db.readyState !== STATES.connected) {
        await eventsLoggerHelper(
          `[getBusinessModels] DB still connecting for business: ${businessId}`, 
          'modelErrors.txt'
        );
        throw AppError.ServiceUnavailable('Business database is still connecting');
      }
    } else {
      const errorMessage = logEnvBasedMsg(
        'Invalid tenant DB connection',
        'Business database connection failed or is unavailable'
      );
      await eventsLoggerHelper(
        `[getBusinessModels] DB connection failed for business: ${businessId}, state: ${db.readyState}`, 
        'modelErrors.txt'
      );
      throw AppError.InternalServerError(errorMessage);
    }
  }
};

/**
 * Retrieves tenant-specific Mongoose models in a multi-tenant architecture, handling caching
 * and schema validation. Works with both single models and model collections.
 *
 * @template T - Optional document type interface (defaults to Record<string, unknown>). Can be either:
 *              - A plain object interface for lean queries
 *              - A Document-extended interface for full Mongoose documents
 *              - Omitted for basic usage
 *
 * @param {Request} req - Express request object containing:
 *              - `businessContext`: { id: string } - Current business/tenant identifier
 *              - `businessDb`: Mongoose Connection - Tenant-specific database connection
 * @param {string | string[]} modelNames - Model name(s) to retrieve. Can be:
 *              - Single model name (string)
 *              - Array of model names
 * @param {Object} [options] - Configuration options
 * @param {boolean} [options.allowPartial=false] - When true:
 *              - Returns successfully found models even if others are missing
 *              - Missing models are listed in the `missing` array
 * @param {boolean} [options.ignoreCache=false] - When true:
 *              - Bypasses both Redis and memory caching
 *              - Forces fresh model resolution from database
 *
 * @returns {Promise<ModelResult<T>>} Result object containing:
 *              - `models`: Requested model(s)
 *              - `missing`: Names of models that couldn't be resolved
 *              - `businessObjId`: Tenant's MongoDB ObjectId
 *
 * @throws {AppError} Possible errors:
 *              - 400: Invalid input parameters
 *              - 401: Missing business context
 *              - 404: Business not found
 *              - 500: Database connection issues
 *              - 500: Missing models in strict mode (when allowPartial=false)
 *
 * @example <caption>Basic single model retrieval</caption>
 * // Returns BusinessOwner model for current tenant
 * const { models: businessOwnerModel } = await getBusinessModels(req, 'BusinessOwner');
 * const owners = await businessOwnerModel.find().lean();
 *
 * @example <caption>Multiple models with type safety</caption>
 * interface IBusinessOwner {
 *   companyName: string;
 *   businessType: string;
 * }
 * 
 * interface ICustomer {
 *   loyaltyPoints: number;
 *   membershipLevel: string;
 * }
 * 
 * // Returns typed BusinessOwner and Customer models
 * const { models } = await getBusinessModels<IBusinessOwner | ICustomer>(req, ['BusinessOwner', 'Customer']);
 * const businessOwnerModel = models['BusinessOwner'] as Model<IBusinessOwner>;
 * const customerModel = models['Customer'] as Model<ICustomer>;
 *
 * @example <caption>Partial model retrieval</caption>
 * // Returns available models even if some are missing
 * const { models, missing } = await getBusinessModels(req, ['BusinessOwner', 'Report'], {
 *   allowPartial: true
 * });
 * if (missing.length) {
 *   console.warn(`Missing models: ${missing.join(', ')}`);
 * }
 *
 * @example <caption>Force fresh model resolution</caption>
 * // Bypasses cache to get latest model definitions
 * const { models: staffModel } = await getBusinessModels(req, 'Staff', {
 *   ignoreCache: true
 * });
 *
 * @example <caption>With document methods</caption>
 * interface IStaffDoc extends Document {
 *   position: string;
 *   getFullName(): string;
 * }
 * 
 * const { models: staffModel } = await getBusinessModels<IStaffDoc>(req, 'Staff');
 * const doc = await staffModel.findById('123');
 * const fullName = doc.getFullName();
 */
const getBusinessModels = async <T extends Record<string, unknown> = Record<string, unknown>>(
  req: Request,
  modelNames: string | string[],
  options: CacheOptions = {}
): Promise<ModelResult<T>> => {
  const { allowPartial = false, ignoreCache = false } = options;

  // Validate inputs and connection
  await validateInputs(req, modelNames);
  const businessId = await validateBusinessContext(req);
  if (!businessId) {
    throw AppError.NotFound('Missing essential business context.');
  }

  const business = await getBusinessFromSystemDB(businessId);

  if (!req.businessDb) {
    throw AppError.InternalServerError('Business DB connection not found on request');
  }
  await validateDBConnection(req.businessDb, businessId);

  const names = Array.isArray(modelNames) ? modelNames : [modelNames];
  const db = req.businessDb;
  const found: Record<string, Model<T>> = {};
  const missing: string[] = [];

  // Debug: Log currently registered models
  if (allowDebugging) {
    __debug({ 
      path: '[getBusinessModels] Currently registered models:', 
      message: db.modelNames()
    });
  }

  for (const name of names) {
    const cacheKey = `business_model:${businessId}:${name}`;
    const config = schemaModule.find(s => s.name === name);

    if (!config) {
      if (allowDebugging) {
        __debug(`[getBusinessModels] No configuration found for model: ${name}`);
      }
      missing.push(name);
      continue;
    }

    // Try cache first if not ignored
    if (!ignoreCache) {
      const cachedModel = await getCachedModel<T>(cacheKey, db);
      if (cachedModel) {
        found[name] = cachedModel;
        continue;
      }
    }

    try {
      let model: Model<T>;

      // Check if model exists directly
      if (db.models[name]) {
        if (allowDebugging) {
          __debug(`[getBusinessModels] Using existing model: ${name}`);
        }
        model = db.models[name] as Model<T>;
      } 
      // Register new model
      else {
        if (allowDebugging) {
          __debug(`[getBusinessModels] Registering new model: ${name}`);
        }
        model = db.model<T>(name, config.schema);
      }

      // Validate the model
      if (!model || typeof model.find !== 'function') {
        throw new Error(`Resolved model is not a valid Mongoose model`);
      }

      found[name] = model;

      // Update cache if not ignored
      if (!ignoreCache) {
        await setCachedModel(cacheKey, model);
      }
    } catch (err: any) {
      const errorMsg = `[getBusinessModels] Model resolution failed for ${name}: ${err.message}`;
      if (allowDebugging) {
        __debug({errorMsg, err});
      }
      await eventsLoggerHelper(`${errorMsg}\nStack: ${err.stack}`, 'modelErrors.txt');
      missing.push(name);
    }
  }

  // Handle missing models
  if (missing.length > 0) {
    const msg = `[getBusinessModels] Missing models: ${missing.join(', ')} | Available: ${db.modelNames().join(', ')}`;
    if (allowDebugging) {
      __debug(msg);
    }
    
    if (!allowPartial) {
      await eventsLoggerHelper(msg, 'modelErrors.txt');
      throw AppError.InternalServerError('One or more models not found in business DB');
    }
  }

  return {
    models: Array.isArray(modelNames) ? found : found[modelNames as string],
    missing,
    businessObjId: toObjectId(business._id.toString())
  };
};

/**
 * Clears cached model definitions for specific business/tenant models from both Redis 
 * and in-memory caches. This is typically used when model schemas change or when
 * you need to force fresh model resolution.
 *
 * @param {string} businessId - The business/tenant identifier (same as used in getBusinessModels)
 * @param {string | string[]} modelNames - Single model name or array of model names to clear
 * @returns {Promise<void>} Resolves when cache clearing is complete (does not throw on Redis errors)
 *
 * @throws Does not throw operational errors but logs them to:
 *         - Debug console (if logging enabled)
 *         - cacheErrors.txt log file
 *
 * @example <caption>Clear single model cache</caption>
 * await clearBusinessModelCache('acme-corp', 'User');
 *
 * @example <caption>Clear multiple models at once</caption>
 * await clearBusinessModelCache('acme-corp', ['User', 'Product', 'Order']);
 *
 * @example <caption>Usage after schema changes</caption>
 * // After modifying User schema
 * await clearBusinessModelCache(req.businessContext.id, 'User');
 * // Subsequent getBusinessModels calls will get fresh model definitions
 *
 * @example <caption>Error handling</caption>
 * try {
 *   await clearBusinessModelCache('acme-corp', 'Inventory');
 * } catch (err) {
 *   // Only possible if non-operational error occurs (e.g., invalid input)
 * }
 *
 * @see getBusinessModels For the corresponding cache retrieval function
 * @see MODEL_CACHE_TTL For the default cache expiration time
 */
const clearBusinessModelCache = async (
  businessId: string,
  modelNames: string | string[]
): Promise<void> => {
  const names = Array.isArray(modelNames) ? modelNames : [modelNames];
  const keysToDelete = names.map(name => `business_model:${businessId}:${name}`);

  try {
    await deleteFromRedis(keysToDelete);
  } catch (err) {
    if (allowDebugging) {
      __debug(`Failed to clear Redis cache: ${(err as Error).message}`);
    }
    eventsLoggerHelper(`Failed to clear Redis cache: ${(err as Error).message}`, 'cacheErrors.txt');
  }

  // Also clear from in-memory cache
  keysToDelete.forEach(key => modelCache.delete(key));
};

export {
  getBusinessModels,
  clearBusinessModelCache,
  serializeForRedis,
  deserializeFromRedis,
  getFromRedisSafely,
  setToRedisSafely,
  cleanCacheIfNeeded
};