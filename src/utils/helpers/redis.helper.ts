import redisWrapper from '@/config/memory/redisConfig';
import { lg, __debug } from '@/config/others/debuggingConfig';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';
import { AppError } from '@/utils/tools/appError';

/**
 * Interface defining the shape of Redis helper functions
 * @interface RedisHelpers
 */
interface RedisHelpers {
  /**
   * Stores a value in Redis with optional expiration
   * @param {string} key - The key to store the value under
   * @param {any} value - The value to store (will be stringified if not a string)
   * @param {number | { EX: number; NX?: boolean }} [options] - Either TTL in seconds or complex options
   * @returns {Promise<string>} Redis status reply ('OK' if successful)
   */
  setToRedis: (key: string, value: any, options?: number | { EX: number; NX?: boolean }) => Promise<string>;
  
  /**
   * Retrieves a value from Redis
   * @template T - The expected type of the stored value
   * @param {string} key - The key to retrieve
   * @returns {Promise<T | string | null>} The stored value (parsed if JSON) or null if not found
   */
  getFromRedis: <T = any>(key: string) => Promise<T | string | null>;
  
  /**
   * Deletes one or more keys from Redis
   * @param {string | string[]} keys - Single key or array of keys to delete
   * @returns {Promise<number>} Number of keys that were deleted
   */
  deleteFromRedis: (keys: string | string[]) => Promise<number>;
  
  /**
   * Finds keys matching a pattern
   * @param {string} pattern - The glob-style pattern to match keys against
   * @returns {Promise<string[]>} Array of matching keys
   */
  findRedisKeys: (pattern: string) => Promise<string[]>;
  
  /**
   * Deletes all keys matching a pattern (uses SCAN for safety with large datasets)
   * @param {string} pattern - The glob-style pattern to match keys against
   * @returns {Promise<number>} Count of keys deleted
   */
  deleteFromRedisByPattern: (pattern: string) => Promise<number>;
  
  /**
   * Flushes all keys from the Redis database
   * @returns {Promise<string>} Redis status reply ('OK' if successful)
   */
  flushAll: () => Promise<string>;
}

const allowDebugging = lg.log_in_helper.redis;

/**
 * Stores a value in Redis with optional expiration.
 * Automatically stringifies non-string values.
 * @function setToRedis
 * @memberof RedisHelpers
 * @param {string} key - The key to store the value under
 * @param {any} value - The value to store (will be stringified if not a string)
 * @param {number | { EX: number; NX?: boolean }} [options=3600] - Either TTL in seconds (default: 3600) or complex options
 * @returns {Promise<string>} Redis status reply ('OK' if successful)
 * @throws {Error} If the operation fails
 * 
 * @example
 * // Simple set with default TTL (3600 seconds)
 * const result = await setToRedis('user:123', { name: 'John' });
 * console.log(result); // 'OK'
 */
export const setToRedis: RedisHelpers['setToRedis'] = async (key, value, options = 3600) => {
  try {
    const storeValue = typeof value === 'string' ? value : JSON.stringify(value);
    
    if (typeof options === 'number') {
      return await redisWrapper.executeCommand<string>(
        'set', 
        key, 
        storeValue, 
        'EX', 
        String(options)
      );
    } else {
      const args = [key, storeValue];
      if (options.EX) args.push('EX', String(options.EX));
      if (options.NX) args.push('NX');
      return await redisWrapper.executeCommand<string>('set', ...args);
    }
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    if (allowDebugging) __debug(`Redis SET Error: ${error.message}`);
    logEnvBasedMsg(
      `Redis SET Error: ${error}`,
      "Error connecting to Redis: Storing data to Redis failed"
    );
    throw error;
  }
};

/**
 * Retrieves a value from Redis, automatically parsing JSON values.
 * @function getFromRedis
 * @memberof RedisHelpers
 * @template T - The expected return type (for JSON values)
 * @param {string} key - The key to retrieve
 * @returns {Promise<T | string | null>} The stored value (parsed if JSON) or null if not found
 * 
 * @example
 * // Get string value
 * const name = await getFromRedis<string>('user:123:name');
 * 
 * // Get JSON object
 * const user = await getFromRedis<User>('user:123');
 */
export const getFromRedis: RedisHelpers['getFromRedis'] = async <T = any>(key: string) => {
  try {
    const data = await redisWrapper.executeCommand<string | null>('get', key);
    if (!data) return null;

    try {
      return JSON.parse(data) as T;
    } catch {
      return data; // Return raw string if not JSON
    }
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    if (allowDebugging) __debug(`Redis GET Error: ${error.message}`);
    logEnvBasedMsg(
      `Redis GET Error: ${error}`,
      "Error connecting to Redis: Retrieving data from Redis failed"
    );
    return null;
  }
};

/**
 * Deletes one or more keys from Redis.
 * @function deleteFromRedis
 * @memberof RedisHelpers
 * @param {string | string[]} keys - Single key or array of keys to delete
 * @returns {Promise<number>} Number of keys that were deleted
 * @throws {Error} If the operation fails
 * 
 * @example
 * // Delete single key
 * const deleted = await deleteFromRedis('user:123');
 * console.log(`Deleted ${deleted} key(s)`);
 * 
 * // Delete multiple keys
 * const deleted = await deleteFromRedis(['user:123', 'session:abc']);
 * console.log(`Deleted ${deleted} key(s)`);
 */
export const deleteFromRedis: RedisHelpers['deleteFromRedis'] = async (keys) => {
  try {
    if (Array.isArray(keys)) {
      if (keys.length === 0) return 0;
      return await redisWrapper.executeCommand<number>('del', ...keys);
    }
    return await redisWrapper.executeCommand<number>('del', keys);
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    if (allowDebugging) __debug(`Redis DELETE Error: ${error.message}`);
    logEnvBasedMsg(
      `Redis DELETE Error: ${error}`,
      "Error connecting to Redis: Deleting data from Redis failed"
    );
    throw error;
  }
};

/**
 * Finds keys matching the given glob-style pattern.
 * Note: Avoid using in production with patterns that might match many keys.
 * @function findRedisKeys
 * @memberof RedisHelpers
 * @param {string} pattern - The glob-style pattern (e.g., 'user:*', 'session:??')
 * @returns {Promise<string[]>} Array of matching keys
 */
export const findRedisKeys: RedisHelpers['findRedisKeys'] = async (pattern) => {
  try {
    return await redisWrapper.executeCommand<string[]>('keys', pattern);
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    if (allowDebugging) __debug(`Redis KEYS Error: ${error.message}`);
    return [];
  }
};

/**
 * Safely deletes all keys matching a pattern using SCAN (safe for large datasets).
 * @function deleteFromRedisByPattern
 * @memberof RedisHelpers
 * @param {string} pattern - The glob-style pattern to match keys against
 * @returns {Promise<number>} Count of keys deleted
 * @throws {Error} If the operation fails
 * 
 * @example
 * // Delete all cached items
 * const deleted = await deleteFromRedisByPattern('cache:*');
 * console.log(`Deleted ${deleted} cache items`);
 */
export const deleteFromRedisByPattern: RedisHelpers['deleteFromRedisByPattern'] = async (pattern) => {
  let deletedCount = 0;
  let cursor = '0';
  const batchSize = 1000;

  try {
    do {
      const [nextCursor, keys] = await redisWrapper.executeCommand<any[]>(
        'scan',
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        batchSize
      );

      if (keys && keys.length > 0) {
        try {
          const deleted = await redisWrapper.executeCommand<number>('unlink', ...keys);
          deletedCount += deleted;
        } catch (batchError) {
          const error = batchError instanceof Error ? batchError : new Error(String(batchError));
          if (allowDebugging) {
            __debug({
              errorDesc: `Batch deletion failed for ${keys.length} keys`, 
              error
            });
          }
        }
      }

      cursor = nextCursor;
    } while (cursor !== '0');

    if (allowDebugging) {
      __debug(`Deleted ${deletedCount} keys matching ${pattern}`);
    }

    return deletedCount;
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    if (allowDebugging) {
      __debug({
        errorDesc: `Redis operation failed for pattern ${pattern}`,
        error: err.message,
        stack: err.stack
      });
    }
    throw err;
  }
};

/**
 * Flushes all keys from the current Redis database.
 * Warning: This is a destructive operation!
 * @function flushAll
 * @memberof RedisHelpers
 * @returns {Promise<string>} Redis status reply ('OK' if successful)
 * @throws {Error} If the operation fails
 */
export const flushAll: RedisHelpers['flushAll'] = async () => {
  try {
    return await redisWrapper.executeCommand<string>('flushAll');
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    if (allowDebugging) __debug(`Redis FLUSHALL Error: ${error.message}`);
    throw error;
  }
};

/**
 * Collection of Redis helper functions with proper error handling and logging.
 * @type {RedisHelpers}
 * 
 * @example
 * // Using the default export
 * import redisHelpers from '@/path/to/redisHelpers';
 * 
 * await redisHelpers.setToRedis('key', 'value');
 * const value = await redisHelpers.getFromRedis('key');
 */
const redisHelpers: RedisHelpers = {
  setToRedis,
  getFromRedis,
  deleteFromRedis,
  findRedisKeys,
  deleteFromRedisByPattern,
  flushAll
};

export default redisHelpers;