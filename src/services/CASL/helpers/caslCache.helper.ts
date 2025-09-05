import { __debug, lg } from '@/config/others/debuggingConfig';
import { Request } from 'express';
import { deleteFromRedis } from '@/utils/helpers/redis.helper';
import { getUserModels } from '@/models/users/getUserModels';
import CaslAuthorizationService from '@/services/CASL/authorization.service';
import config from '@/config/appConfig';
import redisClient from '@/config/memory/redisConfig';
import { UserRole } from '@/types/users/IUsers.type';
import { AppError } from '@/utils/tools/appError';

/**
 * Configuration for logger paths
 */
interface LoggerConfig {
    caslCacheLog: string;
}

/**
 * Result object for cache clearing operations
 */
interface ClearCacheResult {
    success: boolean;
    count?: number;
    error?: string;
    fallbackUsed?: boolean;
}

const logger: LoggerConfig = {
    caslCacheLog: config.logging.controllerErrors.caslCacheLog || 'casl-cache.log'
};

const allowDebugging = lg.log_in_casl_services.CaslCacheHelper;

/**
 * Helper class for managing CASL-related caches
 * @extends CaslAuthorizationService
 */
class CaslCacheHelper extends CaslAuthorizationService {
    protected businessId: string;
    protected redisPrefix: string;

    /**
     * Creates an instance of CaslCacheHelper
     * @param {Request} req - Express request object
     */
    constructor(req: Request) {
        super(req);
        
        if (!this.businessContext?.id) {
            throw AppError.BadRequest('Business context ID is required');
        }
        
        this.businessId = this.businessContext.id;
        this.redisPrefix = `casl:${this.businessId}:`;
        
        if (allowDebugging) {
            __debug({
                pathName: '[caslCache.helper] (CaslCacheHelper constructor)',
                parentContext: this.businessContext,
                businessId: this.businessId,
                sameRequestObject: this.req === req // Should be true
            });
        }
    }

    /**
     * Clear all ability caches for users with specific roles
     * @param {Object} params - Parameters object
     * @param {UserRole[]} params.roleNames - Array of role names to clear
     * @param {Request} params.req - Request object (needed for getUserModels)
     * @returns {Promise<ClearCacheResult>} Result of the operation
     */
    async clearAbilityCacheForRoles(params: { 
        roleNames: UserRole | UserRole[]; 
        req: Request 
    }): Promise<ClearCacheResult> {
        try {
            const roleNames = Array.isArray(params.roleNames) ? params.roleNames : [params.roleNames];
            
            // Get all users with these roles
            const { models, businessObjId } = await getUserModels(
                params.req,
                roleNames,
                { ignoreCache: false, allowPartial: false }
            );
    
            if (allowDebugging) {
                __debug({
                    pathName: '[caslCache.helper] (clearAbilityCacheForRoles)',
                    roleNames,
                    businessObjId,
                    models: models ? Object.keys(models) : []
                });
            }
    
            // Type guard to ensure models is a Record
            if (!models || typeof models !== 'object') {
                throw AppError.NotFound('No user models found');
            }
    
            // Get the model names expected
            const expectedModelNames = roleNames;
            
            // Check which expected models are missing
            const missingModels = expectedModelNames.filter(modelName => {
                // Type assertion to treat models as Record<string, any>
                const modelRecord = models as Record<string, any>;
                return !modelRecord[modelName];
            });
    
            if (allowDebugging) {   
                __debug({
                    pathName: '[caslCache.helper] (clearAbilityCacheForRoles)',
                    missingModels
                });
            }   
            
            // If any models are missing, throw an error
            if (missingModels.length > 0) {
                throw AppError.NotFound(`Missing user models: ${missingModels.join(', ')}`);
            }
    
            if (!businessObjId) {
                throw AppError.NotFound('No business object ID found for user models');
            }
    
            // Get users from all models in parallel
            const usersResults = await Promise.all(
                Object.values(models).map(model => 
                    model.find({ 
                        role: { $in: roleNames },
                        business: businessObjId 
                    }).select('_id role').lean()
                )
            );
    
            // Flatten the array of arrays into single array of user IDs
            const userIds = usersResults.flat().map((user: any) => user._id.toString());
    
            // Clear cache for each user
            await this._clearUserAbilityCaches(userIds);
            
            await this._log(
                `Cleared ability cache for ${userIds.length} users with roles: ${roleNames.join(', ')}`, 
                'info', 
                null, 
                logger.caslCacheLog
            );
            
            return { success: true, count: userIds.length };
        } catch (error) {
            const err = error as Error;
            await this._log(
                `Failed to clear role ability cache: ${err.message}`,
                'error', 
                err, 
                logger.caslCacheLog
            );
            
            // Fallback to pattern-based clearing
            await this._clearAllAbilityCaches();
            
            return { 
                success: false, 
                error: err.message,
                fallbackUsed: true 
            };
        }
    }

    /**
     * Clear ability cache for specific users
     * @param {string[]} userIds - Array of user IDs to clear
     * @returns {Promise<void>}
     */
    async clearAbilityCacheForUsers(userIds: string[]): Promise<void> {
        try {
            if (!Array.isArray(userIds)) {
                throw AppError.NotFound('User IDs must be an array');
            }

            await this._clearUserAbilityCaches(userIds);
            await this._log(
                `Cleared ability cache for ${userIds.length} users`,
                'info', 
                null, 
                logger.caslCacheLog
            );
        } catch (error) {
            const err = error as Error;
            await this._log(
                `Failed to clear user ability cache: ${err.message}`,
                'error', 
                err, 
                logger.caslCacheLog
            );
            await this._clearAllAbilityCaches();
        }
    }

    /**
     * Clear role definition cache
     * @param {UserRole[]} roleNames - Array of role names to clear
     * @returns {Promise<void>}
     */
    async clearRoleCache(roleNames: UserRole[]): Promise<void> {
        try {
            if (!Array.isArray(roleNames)) {
                throw AppError.BadRequest('Role names must be an array');
            }

            const cacheKey = `${this.redisPrefix}roles:${this.businessId}:${roleNames.join(',')}`;
            await deleteFromRedis(cacheKey);
            await this._log(
                `Cleared role cache for ${roleNames.join(', ')}`,
                'info', 
                null, 
                logger.caslCacheLog
            );
        } catch (error) {
            const err = error as Error;
            await this._log(
                `Failed to clear role cache: ${err.message}`,
                'error', 
                err, 
                logger.caslCacheLog
            );
            throw err;
        }
    }

    /**
     * Clear user permission cache
     * @param {string} userId - User ID to clear
     * @returns {Promise<void>}
     */
    async clearUserPermissionCache(userId: string): Promise<void> {
        try {
            if (!userId || typeof userId !== 'string') {
                throw AppError.BadRequest('Invalid user ID');
            }

            const cacheKey = `${this.redisPrefix}user_perms:${userId}:${this.businessId}`;
            await deleteFromRedis(cacheKey);
            await this._log(
                `Cleared permission cache for user ${userId}`,
                'info', 
                null, 
                logger.caslCacheLog
            );
        } catch (error) {
            const err = error as Error;
            await this._log(
                `Failed to clear user permission cache: ${err.message}`,
                'error', 
                err, 
                logger.caslCacheLog
            );
            throw err;
        }
    }

    /**
     * Clear ability caches for multiple users
     * @private
     * @param {string[]} userIds - Array of user IDs
     * @returns {Promise<void>}
     */
    private async _clearUserAbilityCaches(userIds: string[]): Promise<void> {
        if (!Array.isArray(userIds)) {
            throw AppError.BadRequest('User IDs must be an array');
        }

        const deletionPromises = userIds.map(userId => 
            deleteFromRedis(`${this.redisPrefix}ability:${userId}`)
        );
        await Promise.all(deletionPromises);
    }

    /**
     * Clear all ability caches as fallback
     * @public
     * @returns {Promise<void>}
     */
    public async _clearAllAbilityCaches(): Promise<void> {
        try {
            const pattern = `${this.redisPrefix}ability:*`;
            const keys = await redisClient.keys(pattern);
            if (keys.length > 0) {
                await redisClient.del(keys);
                await this._log(
                    `Cleared all ability caches as fallback (${keys.length} keys)`,
                    'info', 
                    null, 
                    logger.caslCacheLog
                );
            }
        } catch (error) {
            const err = error as Error;
            await this._log(
                `Failed to clear all ability caches: ${err.message}`,
                'error', 
                err, 
                logger.caslCacheLog
            );
            throw err;
        }
    }
}

export default CaslCacheHelper;