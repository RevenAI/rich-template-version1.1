import { Request } from 'express';
import CaslCacheHelper from './helpers/caslCache.helper';
import { UserRole } from '@/types/users/IUsers.type';
import { AppError } from '@/utils/tools/appError';

// Define types
interface ClearRolesParams {
    roleNames: UserRole | UserRole[];
    req: Request;
}

interface ClearCacheResult {
    success: boolean;
    count?: number;
    error?: string;
    fallbackUsed?: boolean;
}

// Cache Manager Instance Container (now keyed by businessId from req.schoolContext.id)
const caslCacheManagers = new Map<string, CaslCacheHelper>();

/**
 * Get or create a CaslCacheHelper instance from a request object
 * @param req - Express request object containing schoolContext
 * @returns The cached CaslCacheHelper instance
 * @throws If school context is missing from request
 * @example
 * // Get helper instance from request
 * router.patch('/update', async (req, res) => {
 *   const helper = getCaslCacheHelper(req);
 *   await helper.clearRoleCache(['admin']);
 *   // ... rest of handler
 * });
 */
function getCaslCacheHelper(req: Request): CaslCacheHelper {
    if (!req?.businessContext?.id) {
        throw AppError.BadRequest('Cannot get CaslCacheHelper - missing business context in request');
    }
    
    const businessId = req.businessContext.id;
    if (!caslCacheManagers.has(businessId)) {
        caslCacheManagers.set(businessId, new CaslCacheHelper(req));
    }
    return caslCacheManagers.get(businessId)!;
}

/**
 * Clear all cached instances (for testing or memory management)
 * @example
 * // In your test teardown or memory management routine
 * clearCaslCacheManagers();
 */
function clearCaslCacheManagers(): void {
    caslCacheManagers.clear();
}

/**
 * Clear all ability caches for users with specific roles
 * @param params - Parameters object
 * @param params.roleNames - Array of role names to clear
 * @param params.req - Express request object containing schoolContext
 * @returns Result object with success status and count
 * @example
 * // After updating role permissions
 * const result = await clearAbilityCacheForRoles({
 *   roleNames: ['admin', 'teacher'],
 *   req: expressRequest
 * });
 */
async function clearAbilityCacheForRoles(params: ClearRolesParams): Promise<ClearCacheResult> {
    const helper = getCaslCacheHelper(params.req);
    return helper.clearAbilityCacheForRoles(params);
}

/**
 * Clear ability cache for specific users
 * @param req - Express request object containing schoolContext 
 * @param userIds - Array of user IDs to clear
 * @returns Promise<void>
 * @example
 * // In route handler
 * router.post('/update-users', async (req, res) => {
 *   await clearAbilityCacheForUsers(req, ['user1', 'user2']);
 * });
 */
async function clearAbilityCacheForUsers(req: Request, userIds: string[]): Promise<void> {
    const helper = getCaslCacheHelper(req);
    return helper.clearAbilityCacheForUsers(userIds);
}

/**
 * Clear role definition cache
 * @param req - Express request object containing schoolContext
 * @param roleNames - Array of role names to clear
 * @returns Promise<void>
 * @example
 * // After modifying roles
 * router.post('/update-roles', async (req, res) => {
 *   await clearRoleCache(req, ['admin', 'teacher']);
 * });
 */
async function clearRoleCache(req: Request, roleNames: UserRole[]): Promise<void> {
    const helper = getCaslCacheHelper(req);
    return helper.clearRoleCache(roleNames);
}

/**
 * Clear user permission cache
 * @param req - Express request object containing schoolContext
 * @param userId - The user ID to clear
 * @returns Promise<void>
 * @example
 * // In user update handler
 * router.patch('/users/:id', async (req, res) => {
 *   await clearUserPermissionCache(req, req.params.id);
 * });
 */
async function clearUserPermissionCache(req: Request, userId: string): Promise<void> {
    const helper = getCaslCacheHelper(req);
    return helper.clearUserPermissionCache(userId);
}

/**
 * Clear all ability caches for the current school context
 * @param req - Express request object containing schoolContext
 * @returns Promise<void>
 */
async function clearAllAbilityCache(req: Request): Promise<void> {
    const helper = getCaslCacheHelper(req);
    return helper._clearAllAbilityCaches();
}

export {
    getCaslCacheHelper,
    clearCaslCacheManagers,
    clearAbilityCacheForRoles,
    clearAbilityCacheForUsers, 
    clearRoleCache,
    clearUserPermissionCache,
    clearAllAbilityCache,
    ClearCacheResult
};