import { Request } from 'express';
import redisClient from '@/config/memory/redisConfig';
import { getCaslCacheHelper } from '../caslCache.resolver';
import { lg, __debug } from '../../../config/others/debuggingConfig';
import config from '@/config/appConfig';
import { deleteFromRedisByPattern } from '@/utils/helpers/redis.helper';
import { AppError } from '@/utils/tools/appError';

interface LoggerConfig {
    caslCacheLog: string;
}

interface ResetRolesResult {
    success: boolean;
    cleared: {
        roleDefinitions: number;
        userPermissions: number;
        abilities: string;
    };
    businessId: string;
    error?: string;
}

const logger: LoggerConfig = {
    caslCacheLog: config.logging.controllerErrors.caslCacheLog || 'casl-cache.log'
};

const allowDebugging = lg.log_in_casl_services.CaslCacheHelper;

/**
 * Completely resets all role-related caches for a school
 * @param req - Express request object with schoolContext
 * @returns Result object with operation status
 * @property success - Operation status
 * @property cleared - Count of cleared keys
 * @property cleared.roleDefinitions - Number of role definition keys cleared
 * @property cleared.userPermissions - Number of user permission keys cleared
 * @property cleared.abilities - Indicator that all ability caches were cleared
 * @property businessId - The school ID where caches were cleared
 * @property error - Error message if operation failed
 */
async function resetRolesInMemory(req: Request): Promise<ResetRolesResult> {
    if (!req?.businessContext?.id) {
        throw AppError.BadRequest('Cannot reset roles in memory - missing business context in request');
    }

    try {
        const helper = getCaslCacheHelper(req);
        const businessId = req.businessContext.id;
        const redisPrefix = `casl:${businessId}:`;

        // 1. Clear all role definition caches
        const rolePattern = `${redisPrefix}roles:*`;
        const roleKeys = await redisClient.keys(rolePattern);
        if (roleKeys.length) {
            await redisClient.del(roleKeys);
        }

        // 2. Clear all ability caches (since they depend on roles)
        await helper._clearAllAbilityCaches();

        // 3. Clear all user permission caches
        const userPermPattern = `${redisPrefix}user_perms:*`;
        const userPermKeys = await redisClient.keys(userPermPattern);
        if (userPermKeys.length) {
            await redisClient.del(userPermKeys);
        }

        // Log successful reset
        await helper._log(
            `Reset ALL role caches for school ${businessId}. ` +
            `Cleared ${roleKeys.length} role keys, ${userPermKeys.length} user permission keys`,
            'info', null, logger.caslCacheLog
        );

        return {
            success: true,
            cleared: {
                roleDefinitions: roleKeys.length,
                userPermissions: userPermKeys.length,
                abilities: 'all'
            },
            businessId
        };
    } catch (error) {
        const err = error as Error;
        // Log detailed error
        const helper = getCaslCacheHelper(req);
        await helper._log(
            `Failed to reset role caches: ${err.message}`,
            'error', err, logger.caslCacheLog
        );

        return {
            success: false,
            error: err.message,
            businessId: req.businessContext?.id,
            cleared: {
                roleDefinitions: 0,
                userPermissions: 0,
                abilities: 'none'
            }
        };
    }
}

/**
 * Clears all CASL-related cache entries from Redis.
 * Returns true if deletion occurred, false if no keys were deleted, and throws on errors.
 * 
 * @returns True if keys were deleted, false if none existed
 * @throws If Redis operation fails
 * 
 * @example 1.
 * // To clear all CASL cache entries - simple use:
 * await strictCaslCacheClear();
 *
 * @example 2. - Handle error and track action
 * try {
 *   const cacheWasCleared = await strictCaslCacheClear();
 *   if (cacheWasCleared) {
 *       // Take action if cache was actually cleared
 *   } else {
 *       // Handle case where no keys existed
 *  }
 * } catch (error) {
 *   // Handle Redis errors
 * }
 */
async function strictCaslCacheClear(): Promise<boolean> {
    const pattern = 'casl:*';
    
    try {
        const deletedCount = await deleteFromRedisByPattern(pattern);
        
        if (allowDebugging) {
            __debug(`Cleared ${deletedCount} CASL cache entries.`);
        }
        
        // Return true if any keys were deleted, false otherwise
        return deletedCount > 0;
        
    } catch (error) {
        const err = error as Error;
        if (allowDebugging) {
            __debug({message: 'Failed to clear CASL cache:', err});
        }
        throw err; // Re-throw for caller to handle
    }
}
  
export {
    resetRolesInMemory,
    strictCaslCacheClear,
    ResetRolesResult
};