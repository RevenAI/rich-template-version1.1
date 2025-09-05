import { createMongoAbility, MongoAbility, Subject, subject } from '@casl/ability';
import permissionProcessor from '@/services/CASL/custom/permissionProcessor.helpers';
import { lg, __debug } from '@/config/others/debuggingConfig';
import { Request } from 'express';
import { AppError } from '@/utils/tools/appError';
import { 
  getFromRedis, 
  setToRedis, 
  deleteFromRedis, 
  deleteFromRedisByPattern 
} from '@/utils/helpers/redis.helper';
import { 
  getBusinessModels,
  getFromRedisSafely,
  deserializeFromRedis,
  setToRedisSafely,
  serializeForRedis,
 } from '@/models/BusinessModels.model';
import config, { isDevMode } from '@/config/appConfig';
import { actions, subjects } from '@/services/CASL/authCaslData';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';
import { eventsLoggerHelper, LogMessage } from '@/utils/helpers/eventsLogger.helper';
import { BusinessContext } from '@/types/business/business.type';
import { Model } from 'mongoose';
import { mongooseModel, mongooseObjectId } from '@/types/schema/mongoose';
import { IRole } from '@/models/RBAC/Role.schema';
import { IUserPermission } from '@/models/RBAC/UserPermission.schema';
import { getRoleAndUserPermModels } from '@/models/RBAC/caslModels.helper';
import { logLevels } from '@/lib/common.lib';
import { AuthUser, UserRole } from '@/types/users/IUsers.type';
import { IPermission } from '@/models/RBAC/Permission.schema';
import { userRoles } from '@/lib/userRoles';

interface Models {
  Role: mongooseModel<IRole>;
  UserPermission: mongooseModel<IUserPermission>;
}

interface CachedRules {
  rules: any[];
  expires: number;
}

/**
 * Checks if an object is a Mongoose Model
 * @param {any} obj - The object to check
 * @returns {boolean} True if the object is a Model, false otherwise
 */
function isModel(obj: any): obj is Model<any> {
  return obj && typeof obj === 'object' && 'modelName' in obj;
}

/**
 * Checks if an object is a map of Mongoose Models
 * @param {any} obj - The object to check
 * @returns {boolean} True if the object is a model map, false otherwise
 */
function isModelMap(obj: any): obj is Record<string, Model<any>> {
  return obj && typeof obj === 'object' && !('modelName' in obj);
}

// Constants
const CACHE_TTL = config?.authCASL?.shortTimeout || 30000; //30 seconds default 
const ROLE_CACHE_TTL = config?.authCASL?.longTimeout || 3600; //1 hour for role cache
const SCHEMA_PATH_CACHE_TTL = config?.authCASL?.schemaCacheTTL || 86400; //24 hours default
const { READ } = actions;
const MAX_CONDITION_COMPLEXITY = config?.authCASL?.maxConditionComplexity || 10;
const FORBIDDEN_CONDITION_OPERATORS = ['$where', '$function', '$accumulator', '$expr', '$jsonSchema', '$text'];
type LOG_LEVEL = typeof logLevels[keyof typeof logLevels];

const caslLogPath = config.logging.controllerErrors.caslLog || 'casl.log';
const allowDebugging = lg.log_in_casl_services.CaslAuthorizationService;

// Memory cache
const memoryCache = new Map<string, CachedRules>();

class CaslAuthorizationService {
  protected req: Request;
  protected businessContext: BusinessContext;
  protected redisPrefix: string;

  /**
   * Creates an instance of CaslAuthorizationService
   * @param {Request} req - The Express request object
   */
  constructor(req: Request) {
    this.req = req;
    this.businessContext = this.req.businessContext as BusinessContext;
    this.redisPrefix = `casl:${this.businessContext.id}:`;

    if (allowDebugging) {
      __debug({
        pathName: '[authentication.services] (CaslAuthorizationService in constructor)',
        user: this.req.user,
        businessContext: this.req.businessContext
      });
    }
  }

  /**
   * Logs a message with specified level and optional error
   * @param {string | Record<string, any>} message - The message to log
   * @param {LOG_LEVEL} [level=logLevels.info] - The log level
   * @param {Error | null} [error=null] - Optional error to log
   * @param {string} [authLogPath=caslLogPath] - The log file path
   * @returns {Promise<void>}
   */
  public async _log(
    message: string | Record<string, any>,
    level: LOG_LEVEL = logLevels.info,
    error: Error | null = null,
    authLogPath: string = caslLogPath,
  ): Promise<void> {
    const logData: LogMessage = {
      level,
      message: typeof message === 'string' ? message : JSON.stringify(message),
      service: 'CaslAuthorizationService',
      businessId: this.businessContext?.id || 'global',
      ...(error && { 
        error,
        stack: error.stack 
      })
    };

    await eventsLoggerHelper(logData, authLogPath);

    if (isDevMode) {
      const consoleMessage = `[${level.toUpperCase()}] ${logData.message}`;
      if (level === logLevels.error && error) {
        __debug({consoleMessage, error});
      } else {
        __debug({consoleMessage});
      }
    }
  }

  /**
   * Gets permission models for the current business context
   * @returns {Promise<{ models: Models; businessObjId: mongooseObjectId }>} Object containing models and business ID
   * @throws {AppError} If request or business context is invalid
   */
  public async _getPermModels(): Promise<{ models: Models; businessObjId: mongooseObjectId }> {
    if (!this.req) {
      throw AppError.BadRequest('Missing request object in getModels');
    }

    if (!this.req?.businessContext?.id) {
      throw AppError.ServiceUnavailable('Business context not available');
    }

    try {
      const { models, businessObjId } = await getRoleAndUserPermModels(this.req);

      if (allowDebugging) {
        __debug({
          pathName: '[CaslAuthorizationService] _getPermModels',
          businessId: this.req.businessContext.id,
          models: Object.keys(models),
          businessObjId
        });
      }
      
      if (!models || !businessObjId) {
        throw AppError.InternalServerError('Failed to load business models');
      }

      return { 
        models,
        businessObjId
      };
    } catch (error) {
      await this._log('Failed to get permission models', logLevels.error, error as Error);
      throw error instanceof AppError ? error : AppError.InternalServerError('Failed to retrieve permission data');
    }
  }

/**
 * Creates a CASL ability for the given user with the following behavior:
 * - Validates the business context exists
 * - Checks if user has any roles assigned
 * - Grants full 'manage all' permissions if user has admin role
 * - For non-admin users:
 *   - Checks memory cache first for existing ability rules
 *   - Falls back to Redis cache if memory cache misses
 *   - Generates fresh rules if no cached version exists
 *   - Caches the generated rules in both memory and Redis
 * - Returns empty ability if any errors occur during generation
 * 
 * @param {AuthUser} user - The authenticated user to create ability for
 * @returns {Promise<MongoAbility>} Configured ability instance for the user
 * @throws {AppError} When:
 *   - Business context is invalid (HTTP 400)
 *   - User has no roles assigned (HTTP 400)
 * 
 * @example
 * // Basic usage
 * const ability = await authService.createAbilityForUser(req.user);
 * 
 * @example
 * // Admin user automatically gets full permissions
 * const adminUser = { role: userRoles.ADMIN, ... };
 * const adminAbility = await authService.createAbilityForUser(adminUser);
 * console.log(adminAbility.can('manage', 'all')); // true
 */
async createAbilityForUser(user: AuthUser): Promise<MongoAbility> {
  if (!this.businessContext?.id) {
    await this._log('Business context is required', 'warn');
    throw AppError.BadRequest('Invalid request context');
  }

  // Normalize roles to array and validate
  const userRolesArray = Array.isArray(user.role) ? user.role : [user.role];
  if (userRolesArray.length === 0) {
    await this._log(`Invalid user roles: ${JSON.stringify(user.role)}`, 'warn');
    throw AppError.BadRequest('Invalid user permissions');
  }

  // Check for admin role using centralized userRoles
  const isAdmin = userRolesArray.includes(userRoles.ADMIN);
  
  if (isAdmin) {
    await this._log(`Creating admin ability for user ${user._id} with roles: ${userRolesArray.join(', ')}`, 'debug');
    return createMongoAbility([{
      action: actions.MANAGE,
      subject: subjects.ALL,
    }]) as MongoAbility;
  }

  const cacheKey = `${this.redisPrefix}ability:${user._id}`;

  try {
    // Check memory cache
    const cachedEntry = memoryCache.get(cacheKey);
    if (cachedEntry && cachedEntry.expires > Date.now()) {
      await this._log(`Using memory-cached ability for user ${user._id}`, 'debug');
      return createMongoAbility(cachedEntry.rules) as MongoAbility;
    }

    // Check Redis cache
    const redisRules = await this._getCachedRules(cacheKey);
    if (redisRules) {
      memoryCache.set(cacheKey, {
        rules: redisRules,
        expires: Date.now() + CACHE_TTL
      });
      return createMongoAbility(redisRules) as MongoAbility;
    }

    // Generate and cache new rules
    const rules = await this._getUserRules(user);
    
    memoryCache.set(cacheKey, {
      rules,
      expires: Date.now() + CACHE_TTL
    });
    await this._cacheRules(cacheKey, rules);

    return createMongoAbility(rules) as MongoAbility;
  } catch (error) {
    await this._log(
      `Ability creation failed for user ${user._id}`,
      'error',
      error instanceof Error ? error : new Error(String(error))
    );
    return createMongoAbility([]) as MongoAbility;
  }
}

  /**
   * Gets all rules for a user by combining role and user-specific permissions
   * @param {AuthUser} user - The user to get rules for
   * @returns {Promise<any[]>} Array of CASL rules
   * @throws {AppError} If user has invalid roles
   */
  private async _getUserRules(user: AuthUser): Promise<any[]> {
    if (!Array.isArray(user.role) || user.role.length === 0) {
      throw AppError.BadRequest('Invalid user roles');
    }

    const { models, businessObjId } = await this._getPermModels();
    const Role = models.Role;
    const UserPermission = models.UserPermission;
    const businessId = this.businessContext.id;

    // Get cached data
    const [roles, userPermission] = await Promise.all([
      this._getCachedRoles(user.role, businessId, businessObjId, Role),
      this._getCachedUserPermissions(user._id.toString(), businessId, businessObjId, UserPermission)
    ]);

    // Process rules in parallel
    const [roleRules, userRules] = await Promise.all([
      this._processRolePermissions(roles),
      this._processUserPermissions(userPermission)
    ]);

    const rules = [...roleRules, ...userRules];

    if (rules.length === 0) {
      throw AppError.Forbidden('No valid permissions defined');
    }

    await this._log(`Generated ${rules.length} rules for user ${user._id}`, logLevels.debug);
    return rules;
  }

  /**
   * Gets cached roles from Redis or database
   * @param {string[]} roleNames - Array of role names
   * @param {string} businessId - The business ID
   * @param {mongooseModel<IRole>} RoleModel - The Role model
   * @returns {Promise<IRole[]>} Array of role documents
   * @throws {AppError} If roles are not found
   */
  private async _getCachedRoles(
    roleNames: string[],
    businessId: string,
    businessObjId: mongooseObjectId,
    RoleModel: mongooseModel<IRole>
  ): Promise<IRole[]> {
    const cacheKey = `${this.redisPrefix}roles:${businessId}:${roleNames.join(',')}`;
    
    try {
      const cached = await getFromRedisSafely(cacheKey);
      if (cached) {
        const deserialized = deserializeFromRedis(cached);
        if (deserialized && Array.isArray(deserialized)) {
          return deserialized as IRole[];
        }
      }

      const roles = await RoleModel.find({
        name: { $in: roleNames },
        business: businessObjId
      }).lean();

      if (!roles?.length) {
        throw AppError.NotFound(`No roles found for ${roleNames.join(', ')}`);
      }

      await setToRedisSafely(cacheKey, roles, ROLE_CACHE_TTL);
      return roles as IRole[];
    } catch (error) {
      await this._log(
        {
          msg: 'Permission cache error',
          roleNames,
          businessId,
        },
        logLevels.warn,
        error as Error
      );
      throw error;
    }
  }

  /**
   * Gets cached user permissions from Redis or database
   * @param {string} userId - The user ID
   * @param {string} businessId - The business ID
   * @param {mongooseModel<IUserPermission>} UserPermissionModel - The UserPermission model
   * @returns {Promise<IUserPermission | null>} User permission document or null if not found
   */
  private async _getCachedUserPermissions(
    userId: string,
    businessId: string,
    businessObjId: mongooseObjectId,
    UserPermissionModel: mongooseModel<IUserPermission>
  ): Promise<IUserPermission | null> {
    const cacheKey = `${this.redisPrefix}user_perms:${userId}:${businessId}`;
    
    try {
      const cached = await getFromRedisSafely(cacheKey);
      if (cached) {
        const deserialized = deserializeFromRedis(cached);
        if (deserialized && typeof deserialized === 'object' && 'user' in deserialized) {
          return deserialized as unknown as IUserPermission;
        }
      }

      const permissions = await UserPermissionModel.findOne({
        user: userId,
        business: businessObjId
      }).lean();

      await setToRedisSafely(cacheKey, permissions, CACHE_TTL);
      return permissions as unknown as IUserPermission;
    } catch (error) {
      await this._log(
        {
          msg: 'Permission cache error',
          userId,
          businessId,
        },
        logLevels.warn,
        error as Error
      );
      throw error;
    }
  }

  /**
   * Processes role permissions into CASL rules
   * @param {IRole[]} roles - Array of role documents
   * @returns {Promise<any[]>} Array of CASL rules
   */
  private async _processRolePermissions(roles: IRole[]): Promise<any[]> {
    return (await Promise.all(
      roles.flatMap(role => 
        (role.permissions || []).map(async perm => {
          try {
            return await this._convertToCaslRule(perm, false);
          } catch (error) {
            await this._log('Failed to convert role permission', logLevels.warn, error as Error);
            return null;
          }
        })
      )
    )).filter(Boolean) as any[];
  }

  /**
   * Processes user permissions into CASL rules
   * @param {IUserPermission | null} userPermission - User permission document or null
   * @returns {Promise<any[]>} Array of CASL rules
   */
  private async _processUserPermissions(userPermission: IUserPermission | null): Promise<any[]> {
    if (!userPermission) return [];
    
    return (await Promise.all(
      (userPermission.permissions || []).map(async perm => {
        try {
          return await this._convertToCaslRule(perm, userPermission.inverted || false);
        } catch (error) {
          await this._log('Failed to convert user permission', logLevels.warn, error as Error);
          return null;
        }
      })
    )).filter(Boolean) as any[];
  }

  /**
   * Gets cached rules from Redis
   * @param {string} cacheKey - The cache key
   * @returns {Promise<any[] | null>} Cached rules or null if not found
   */
  private async _getCachedRules(cacheKey: string): Promise<any[] | null> {
    try {
      const cached = await getFromRedisSafely(cacheKey);
      if (!cached) return null;

      const deserialized = deserializeFromRedis(cached);
      if (!deserialized || !Array.isArray(deserialized)) {
        await this._log(`Invalid cached rules format for key ${cacheKey}`, logLevels.warn);
        await deleteFromRedis(cacheKey); // Clean up invalid cache
        return null;
      }
      return deserialized as any[];
    } catch (error) {
      await this._log('Failed to get cached rules', logLevels.warn, error as Error);
      return null;
    }
  }

  /**
   * Caches rules in Redis
   * @param {string} cacheKey - The cache key
   * @param {any[]} rules - The rules to cache
   * @returns {Promise<void>}
   */
  private async _cacheRules(cacheKey: string, rules: any[]): Promise<void> {
    try {
      const serialized = serializeForRedis(rules);
      if (!serialized) {
        throw new Error('Failed to serialize rules for caching');
      }
      await setToRedisSafely(cacheKey, serialized, CACHE_TTL);
    } catch (error) {
      await this._log('Failed to cache rules', logLevels.warn, error as Error);
    }
  }
  
  /**
   * Converts a permission object to a CASL rule
   * @param {IPermission} perm - The permission to convert
   * @param {boolean} [inverted=false] - Whether the permission is inverted
   * @returns {Promise<any>} The CASL rule
   * @throws {AppError} If permission is invalid
   */
  private async _convertToCaslRule(perm: IPermission, inverted = false): Promise<any> {
    try {
      // Validate and sanitize actions
      const actions = Array.isArray(perm.actions) ? perm.actions : [perm.actions];
      if (!actions.every(a => typeof a === 'string')) {
        throw AppError.BadRequest('Invalid action format');
      }

      // Validate subject
      if (typeof perm.subject !== 'string') {
        throw AppError.BadRequest('Invalid subject format');
      }

      // Resolve dynamic conditions if present
      let resolvedConditions = null;
      if (perm.conditions) {
        try {
          const sanitizedConditions = this._sanitizeConditions(perm.conditions);
          if (sanitizedConditions) {
            resolvedConditions = await permissionProcessor.resolvePermissionTemplates(
              { 
                subject: perm.subject, 
                actions: actions,
                conditions: sanitizedConditions
              },
              this.req.user as AuthUser
            ).then(res => res.conditions);
          }
        } catch (error) {
          await this._log('Condition resolution failed', logLevels.warn, error as Error);
        }
      }

      // Resolve dynamic fields if present
      let resolvedFields = null;
      if (perm.fields) {
        try {
          const isValid = await this._validateFields(perm.subject, perm.fields);
          if (!isValid) {
            throw AppError.BadRequest('Invalid permission fields');
          }
          resolvedFields = await Promise.all(
            perm.fields.map(f => 
              typeof f === 'string' && f.startsWith('${') && f.endsWith('}') 
                ? permissionProcessor.resolvePermissionTemplates(
                    { subject: perm.subject, actions: actions, fields: [f] },
                    this.req.user as AuthUser
                  ).then(res => res.fields?.[0] || f)
                : f
            )
          );
        } catch (error) {
          await this._log('Field resolution failed', logLevels.warn, error as Error);
        }
      }

      return {
        action: actions,
        subject: perm.subject,
        ...(inverted && { inverted: true }),
        ...(resolvedConditions && { conditions: resolvedConditions }),
        ...(resolvedFields && { fields: resolvedFields })
      };
    } catch (error) {
      await this._log('Failed to convert permission', logLevels.error, error as Error);
      throw error;
    }
  }

  /**
   * Sanitizes conditions object by removing prohibited operators and limiting complexity
   * @param {Record<string, any>} conditions - The conditions to sanitize
   * @returns {Record<string, any> | null} Sanitized conditions or null if invalid
   * @throws {AppError} If conditions contain prohibited operators or are too complex
   */
  private _sanitizeConditions(conditions: Record<string, any>): Record<string, any> | null {
    if (!conditions || typeof conditions !== 'object' || Array.isArray(conditions)) {
      return null;
    }

    // Check for forbidden operators
    const conditionStr = JSON.stringify(conditions);
    if (FORBIDDEN_CONDITION_OPERATORS.some(op => conditionStr.includes(op))) {
      throw AppError.BadRequest('Condition contains prohibited operators');
    }

    // Limit condition complexity
    if (Object.keys(conditions).length > MAX_CONDITION_COMPLEXITY) {
      throw AppError.BadRequest('Condition too complex');
    }

    // Deep sanitize
    const cleanConditions: Record<string, any> = {};
    for (const [key, value] of Object.entries(conditions)) {
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        cleanConditions[key] = this._sanitizeConditions(value);
      } else if (value === null || typeof value !== 'object') {
        cleanConditions[key] = value;
      }
    }

    return cleanConditions;
  }

  /**
   * Validates that permission fields exist in the subject's schema
   * @param {string} subject - The subject name
   * @param {string[]} fields - The fields to validate
   * @returns {Promise<boolean>} True if all fields are valid, false otherwise
   */
  private async _validateFields(subject: string, fields: string[]): Promise<boolean> {
    if (!Array.isArray(fields)) {
      return false;
    }

    try {
      // Generate Redis cache key
      const cacheKey = `schema:${this.businessContext?.id || 'global'}:${subject}:paths`;
      
      // Try to get from Redis cache first
      const cachedPaths = await getFromRedis(cacheKey);
      let schemaPaths: string[] = [];
      
      if (cachedPaths && Array.isArray(cachedPaths)) {
        schemaPaths = cachedPaths;
      } else {
        // Cache miss - load from database
        const { models } = await getBusinessModels(this.req, subject);
        
        if (!models || typeof models !== 'object') {
          await this._log(`Model not found for subject: ${subject}`, logLevels.warn);
          return false;
        }

        // Handle both single model and model map cases
        let model: Model<any>;
        if (isModel(models)) {
          model = models;
        } else if (isModelMap(models)) {
          model = models[subject];
        } else {
          throw new Error(`Invalid models type for subject: ${subject}`);
        }

        if (!model?.schema) {
          await this._log(`Model schema not found for subject: ${subject}`, logLevels.warn);
          return false;
        }

        // Get all schema paths
        schemaPaths = Object.keys(model.schema.paths);
        
        // Cache in Redis with TTL
        await setToRedis(cacheKey, schemaPaths, SCHEMA_PATH_CACHE_TTL);
        await this._log(`Cached schema paths for subject: ${subject}`, logLevels.debug);
      }

      // Validate each field
      const isValid = fields.every(field => this._validateFieldPath(field, schemaPaths));
      if (!isValid) {
        await this._log(`Invalid fields detected for subject ${subject}: ${fields.join(', ')}`, logLevels.warn);
      }
      return isValid;
      
    } catch (error) {
      await this._log('Field validation error', logLevels.error, error as Error);
      return false;
    }
  }

  /**
   * Validates a single field path against schema paths
   * @param {string} field - The field path to validate
   * @param {string[]} schemaPaths - Array of valid schema paths
   * @returns {boolean} True if field is valid, false otherwise
   */
  private _validateFieldPath(field: string, schemaPaths: string[]): boolean {
    // Handle top-level fields
    if (schemaPaths.includes(field)) return true;
    
    // Handle nested paths (e.g., 'profile.address')
    const pathParts = field.split('.');
    let currentPath = '';
    
    return pathParts.every(part => {
      currentPath = currentPath ? `${currentPath}.${part}` : part;
      return schemaPaths.includes(currentPath);
    });
  }

  /**
   * Checks if a user can perform an action on a subject
   * @param {AuthUser} user - The user to check
   * @param {string} action - The action to check
   * @param {Subject} subject - The subject to check
   * @param {string} [field] - Optional field to check
   * @returns {Promise<boolean>} True if allowed, false otherwise
   */
  async can(
    user: AuthUser,
    action: string,
    subject: Subject,
    field?: string
  ): Promise<boolean> {
    try {
      const ability = await this.createAbilityForUser(user);
      const result = ability.can(action, subject, field);
      await this._log(`Permission check: ${action} on ${subject} - ${result ? 'ALLOWED' : 'DENIED'}`, logLevels.debug);
      return result;
    } catch (error) {
      await this._log('Permission check failed', logLevels.error, error as Error);
      return false;
    }
  }

  /**
   * Filters data based on user's read permissions for a subject
   * @template T
   * @param {AuthUser} user - The user to check permissions for
   * @param {string} subjectName - The subject name
   * @param {T | T[]} data - The data to filter (single item or array)
   * @returns {Promise<T | T[] | null>} Filtered data or null/empty array if no access
   */
  async filterData<T extends Record<string, any>>(
    user: AuthUser,
    subjectName: string,
    data: T | T[]
  ): Promise<T | T[] | null> {
    try {
      const ability = await this.createAbilityForUser(user);

      let result: T | T[] | null;

      if (Array.isArray(data)) {
        result = data.filter(item => 
          ability.can(READ, subject(subjectName, item))
        ) as T[];

        await this._log(
          `Filtered ${subjectName} array from ${data.length} to ${(result as T[]).length} items`,
          logLevels.debug
        );
      } else {
        result = ability.can(READ, subject(subjectName, data)) ? data : null;
        await this._log(
          `Filtered ${subjectName} ${result ? 'ALLOWED' : 'DENIED'}`,
          logLevels.debug
        );
      }

      return result;
    } catch (error) {
      await this._log('Data filtering failed', logLevels.error, error as Error);
      return Array.isArray(data) ? [] : null;
    }
  }

  /**
   * Updates permissions for a role
   * @param {string} roleName - The role name to update
   * @param {IPermission[]} permissions - The new permissions
   * @returns {Promise<IRole>} The updated role document
   * @throws {AppError} If role not found or permissions are invalid
   */
  async updateRolePermissions(roleName: string, permissions: IPermission[]): Promise<IRole> {
    try {
      // Validate permissions first
      this._validatePermissions(permissions);

      const { models, businessObjId } = await this._getPermModels();
      
      const updatedRole = await models.Role.findOneAndUpdate(
        { name: roleName, business: businessObjId },
        { $set: { permissions } },
        { new: true, runValidators: true }
      );

      if (!updatedRole) {
        const message = `Role not found: ${roleName}`;
        await this._log(message, logLevels.warn);
        throw AppError.NotFound(logEnvBasedMsg(
          message,
          'Requested role not found.'
        ));
      }

      await this._clearRoleCaches(roleName);
      await this._log(`Updated permissions for role: ${roleName} in business ${this.businessContext.id.toUpperCase()}`, logLevels.info);
      return updatedRole as IRole;
    } catch (error) {
      await this._log(`Failed to update permissions for role ${roleName}`, logLevels.error, error as Error);
      throw AppError.InternalServerError(logEnvBasedMsg(
        `Failed to update role permissions: ${(error as Error).message}`,
        'Failed to update permissions. Please try again.'
      ));
    }
  }

  /**
   * Updates permissions for a user
   * @param {string} userId - The user ID to update
   * @param {Object} updates - The updates to apply
   * @param {IPermission[]} [updates.permissions] - New permissions
   * @param {boolean} [updates.inverted] - Whether permissions are inverted
   * @returns {Promise<IUserPermission>} The updated user permission document
   * @throws {AppError} If user permission not found or updates are invalid
   */
  async updateUserPermissions(
    userId: string,
    updates: { permissions?: IPermission[]; inverted?: boolean }
  ): Promise<IUserPermission> {
    try {
      if (updates.permissions) {
        this._validatePermissions(updates.permissions);
      }

      const { models, businessObjId } = await this._getPermModels();
      
      const userPerm = await models.UserPermission.findOneAndUpdate(
        { user: userId, business: businessObjId },
        { $set: updates },
        { upsert: true, new: true, runValidators: true }
      );

      if (!userPerm) {
        throw AppError.NotFound('User permission record not found');
      }

      await deleteFromRedis(`${this.redisPrefix}ability:${userId}`);
      await this._log(`Updated permissions for user: ${userId} in business ${this.businessContext.id}`, logLevels.info);
      return userPerm as IUserPermission;
    } catch (error) {
      await this._log(`Failed to update permissions for user ${userId}`, logLevels.error, error as Error);
      throw AppError.InternalServerError(logEnvBasedMsg(
        `Failed to update user permissions: ${(error as Error).message}`,
        'Failed to update permissions. Please try again.'
      ));
    }
  }

  /**
   * Validates permission objects
   * @param {IPermission[]} permissions - The permissions to validate
   * @throws {AppError} If permissions are invalid
   */
  private _validatePermissions(permissions: IPermission[]): void {
    if (!Array.isArray(permissions)) {
      throw AppError.BadRequest('Permissions must be an array');
    }

    permissions.forEach((perm, index) => {
      if (!perm.subject || typeof perm.subject !== 'string') {
        throw AppError.BadRequest(`Permission at index ${index} has invalid subject`);
      }

      const actions = Array.isArray(perm.actions) ? perm.actions : [perm.actions];
      if (actions.length === 0 || !actions.every(a => typeof a === 'string')) {
        throw AppError.BadRequest(`Permission at index ${index} has invalid actions`);
      }

      if (perm.conditions) {
        this._sanitizeConditions(perm.conditions);
      }

      if (perm.fields && !Array.isArray(perm.fields)) {
        throw AppError.BadRequest(`Permission at index ${index} has invalid fields`);
      }
    });
  }

  /**
   * Clears schema cache for a subject
   * @param {string} subject - The subject to clear cache for
   * @returns {Promise<void>}
   */
  async clearSchemaCache(subject: string): Promise<void> {
    try {
      const cacheKey = `schema:${this.businessContext?.id || 'global'}:${subject}:paths`;
      await deleteFromRedis(cacheKey);
      await this._log(`Cleared schema cache for subject: ${subject}`, logLevels.info);
    } catch (error) {
      await this._log('Failed to clear schema cache', logLevels.error, error as Error);
    }
  }

  /**
   * Clears all caches related to a role
   * @param {string} roleName - The role name to clear caches for
   * @returns {Promise<void>}
   */
  private async _clearRoleCaches(roleName: string): Promise<void> {
    try {
      // Pattern for all ability caches for this business
      const abilityPattern = `${this.redisPrefix}ability:*`;
  
      // Efficient deletion using SCAN
      const deletedAbilityKeys = await deleteFromRedisByPattern(abilityPattern);
  
      // Delete specific role cache key
      const roleCacheKey = `${this.redisPrefix}roles:${this.businessContext.id}:${roleName}`;
      await deleteFromRedis(roleCacheKey);
  
      await this._log(
        `Cleared ${deletedAbilityKeys} ability cache keys and role cache for role: ${roleName}`,
        logLevels.debug
      );
    } catch (error) {
      await this._log('Failed to clear role caches', logLevels.error, error as Error); 
    }
  }

  /**
 * Clears all caches related to a specific user
  * @param {string} userId - The user ID to clear caches for
  * @returns {Promise<void>}
  */
 public async _clearUserCache(userId: string): Promise<void> {
   try {
     // Clear memory cache
     const userCacheKey = `${this.redisPrefix}ability:${userId}`;
     memoryCache.delete(userCacheKey);
 
     // Clear Redis cache
     await deleteFromRedis(userCacheKey);
 
     // Clear user permissions cache
     const userPermsCacheKey = `${this.redisPrefix}user_perms:${userId}:${this.businessContext.id}`;
     await deleteFromRedis(userPermsCacheKey);
 
     await this._log(
       `Cleared all caches for user ${userId}`,
       logLevels.debug
     );
   } catch (error) {
     await this._log(
       `Failed to clear user cache for ${userId}`,
       logLevels.error,
       error as Error
     );
   }
 }

}

export default CaslAuthorizationService;