import { subjects, actions } from "@/services/CASL/authCaslData";
import { formatString, sanitizeString } from "@/utils/helpers/validations.helper";
import config from "@/config/appConfig";
import { eventsLoggerHelper } from "@/utils/helpers/eventsLogger.helper";
import { 
  setToRedis, 
  getFromRedis, 
  deleteFromRedis, 
  findRedisKeys 
} from "@/utils/helpers/redis.helper";
import { logEnvBasedMsg } from "@/utils/helpers/logEnvBasedMsg.helper";
import { AppError } from "@/utils/tools/appError";

interface Permission {
  subject: string;
  actions: string | string[];
  conditions?: Record<string, any>;
  fields?: string[];
}

interface ProcessedPermission {
  subject: string;
  actions: string[];
  conditions?: Record<string, any>;
  fields?: string[];
}

interface ProcessOptions {
  allowTemplates?: boolean;
}

interface Context {
  [key: string]: any;
}

class PermissionProcessor {
  private permAction = actions;

  /**
 * Validates a set of permission objects against system-defined subjects and actions,
 * processes dynamic values (conditions, fields), and applies Redis-based caching
 * to reduce redundant validation.
 *
 * **Validation checks include:**
 * - Ensures `permissions` is an array.
 * - Ensures each permission has a valid `subject` from system enums.
 * - Ensures each permission has valid `actions` from system enums.
 * - Normalizes `subject` and `actions` (string sanitization + formatting).
 * - Optionally processes template variables in `conditions` and `fields` when `allowTemplates` is true.
 *
 * **Caching behavior:**
 * - Generates a deterministic cache key from the permissions payload and `allowTemplates` flag.
 * - On cache hit, returns previously processed results (skipping validation).
 * - On cache miss, processes permissions and stores results in Redis.
 *
 * **Logging behavior:**
 * - Logs cache hits and sets to `permissionCache.log`.
 * - Logs validation or processing errors to `permissionErrors.log`.
 *
 * @param {Permission[]} permissions - Array of raw permission objects to validate and process.
 * @param {ProcessOptions} [options] - Optional processing configuration.
 * @param {boolean} [options.allowTemplates=false] - Whether to allow template variables in conditions/fields.
 *
 * @returns {Promise<ProcessedPermission[]>} Array of validated and processed permission objects.
 *
 * @throws {AppError} - If:
 *   - `permissions` is not an array.
 *   - A permission is missing `subject` or `actions`.
 *   - A subject is not part of system-defined subjects.
 *   - Any actions are not part of system-defined actions.
 *
 * @example
 * // Basic usage with validation only
 * const processed = await validateAndProcessPermissions([
 *   { subject: 'User', actions: ['read', 'update'] }
 * ]);
 *
 * @example
 * // With template variables enabled
 * const processed = await validateAndProcessPermissions([
 *   { subject: 'Order', actions: ['create'], conditions: { "{{var}}": "value" } }
 * ], { allowTemplates: true });
 *
 * @example
 * // Redis cache will be used automatically if enabled in config
 * config.redis.enabled = true;
 * await validateAndProcessPermissions(permissionsArray);
 */
 public async validateAndProcessPermissions(
    permissions: Permission[],
    { allowTemplates = false }: ProcessOptions = {}
  ): Promise<ProcessedPermission[]> {
    if (!Array.isArray(permissions)) {
      const errorMessage = logEnvBasedMsg(
        `Invalid permissions input: Expected array but got ${typeof permissions}`,
        'Invalid permissions format'
      );
      throw AppError.BadRequest(errorMessage);
    }

    // Generate cache key
    const cacheKey = `permissions:${JSON.stringify(permissions)}:${allowTemplates}`;
    
    try {
      // Try to get from Redis cache if enabled
      if (config.redis.enabled) {
        const cached = await getFromRedis(cacheKey);
        if (cached) {
          eventsLoggerHelper({
            message: 'Permissions cache hit',
            cacheKey
          }, 'permissionCache.log');
          return cached as ProcessedPermission[];
        }
      }

      const processedPermissions = permissions.map((perm, index) => {
        // Validate basic structure
        if (!perm.subject || typeof perm.subject !== 'string') {
          const errorMessage = logEnvBasedMsg(
            `Permission at index ${index} is missing a valid subject`,
            'Invalid permission structure'
          );
          throw AppError.BadRequest(errorMessage);
        }

        // ENSURE SUBJECT EXISTS IN PRE-DEFINED SYSTEM ENUM
        // Normalize system-defined subjects and actions
        const validSubjects = new Set(Object.values(subjects).map(s => sanitizeString(formatString(s, 3))));
        const validActions = new Set(Object.values(this.permAction).map(a => sanitizeString(formatString(a, 3))));

        // Validate subject
        const normalizedSubject = sanitizeString(formatString(perm.subject, 3));
        if (!validSubjects.has(normalizedSubject)) {
          throw AppError.BadRequest(
            logEnvBasedMsg(
              `Invalid subject provided: "${perm.subject}". It does not match any predefined subjects.`,
              `Subject not accepted. Please provide a valid system-defined subject.`
            )
          );
        }

        // ENSURE ACTION EXISTS IN PRE-DEFINED SYSTEM ENUM
        // Handle single action vs array
        const actions = Array.isArray(perm.actions) ? perm.actions : 
                       (perm.actions ? [perm.actions] : null);
        
        if (!actions || actions.length === 0 || !actions.every(a => typeof a === 'string')) {
          const errorMessage = logEnvBasedMsg(
            `Permission at index ${index} must have valid actions`,
            'Invalid permission actions'
          );
          throw AppError.BadRequest(errorMessage);
        }

        // Validate actions
        const sanitizedActions = actions.map(a => sanitizeString(formatString(a, 3)));
        const invalidActions = sanitizedActions.filter(action => !validActions.has(action));

        if (invalidActions.length > 0) {
          throw AppError.BadRequest(
            logEnvBasedMsg(
              `Invalid action(s) provided: "${invalidActions.join(', ')}". These actions are not defined in the system.`,
              `Action(s) not accepted: "${invalidActions.join(', ')}". Please use only valid system-defined actions.`
            )
          );
        }
                    
        // Process conditions if present
        let processedConditions = null;
        if (perm.conditions) {
          processedConditions = this._processConditions(perm.conditions, allowTemplates);
        }

        // Process fields if present
        let processedFields = null;
        if (perm.fields) {
          processedFields = this._processFields(perm.fields, allowTemplates);
        }

        return {
          subject: perm.subject === subjects.ALL 
            ? sanitizeString(formatString(perm.subject, 3)) 
            : sanitizeString(formatString(perm.subject, 4)),
          actions: sanitizedActions,
          ...(processedConditions && { conditions: processedConditions }),
          ...(processedFields && { fields: processedFields })
        };
      });

      // Cache the processed permissions if Redis is enabled
      if (config.redis.enabled) {
        await setToRedis(
          cacheKey,
          processedPermissions,
          config?.authCASL?.schemaCacheTTL || 3600  // Use schemaCacheTTL or default to 1 hour
        );
        eventsLoggerHelper({
          message: 'Permissions cache set',
          cacheKey,
          ttl: config?.authCASL?.schemaCacheTTL || 3600
        }, 'permissionCache.log');
      }

      return processedPermissions;
    } catch (error) {
      eventsLoggerHelper({
        message: 'Permission processing error',
        error: (error as Error).message,
        stack: (error as Error).stack,
        cacheKey
      }, 'permissionErrors.log');
      
      throw error;
    }
  }

/**
 * Resolves dynamic template variables within a permission object.
 *
 * This method processes placeholders (e.g., `"${userId}"`) found in
 * the permission's `conditions` and/or `fields` by replacing them with
 * values from the provided `context`.
 *
 * **Caching Behavior:**
 * - If Redis caching is enabled (`config.redis.enabled`), resolved
 *   permissions are cached using a unique key derived from the
 *   `permission` and `context` values.
 * - Cache TTL is determined by `config.authCASL.schemaCacheTTL` (in seconds),
 *   defaulting to `1800` (30 minutes) if not provided.
 * - Cache hits and sets are logged to `permissionCache.log`.
 *
 * **Use Cases:**
 * - Dynamically binding resource IDs, user IDs, or tenant IDs into
 *   permission definitions before enforcement.
 * - Improving performance by avoiding repeated template resolution
 *   for the same `permission` + `context` combination.
 *
 * @param {ProcessedPermission} permission - The permission object to resolve.
 *   May include:
 *   - `conditions` (object) — possibly containing template strings.
 *   - `fields` (array) — possibly containing template strings.
 *
 * @param {Context} [context={}] - Key-value mapping of variables to use for
 *   template resolution. Keys should match placeholders without `${}`.
 *   Defaults to an empty object.
 *
 * @returns {Promise<ProcessedPermission>} A new `ProcessedPermission` object
 *   with all resolvable templates replaced by their corresponding values.
 *   If caching is enabled, the resolved object may be served from Redis.
 *
 * @throws {Error} If template resolution fails or Redis operations error out.
 *
 * @example
 * // Example: Replacing userId in conditions
 * await resolvePermissionTemplates(
 *   {
 *     action: 'read',
 *     resource: 'Post',
 *     conditions: { authorId: '${userId}' }
 *   },
 *   { userId: '12345' }
 * );
 * // → { action: 'read', resource: 'Post', conditions: { authorId: '12345' } }
 *
 * @example
 * // Example: Using with fields
 * await resolvePermissionTemplates(
 *   {
 *     action: 'read',
 *     resource: 'Post',
 *     fields: ['title', '${sensitiveField}']
 *   },
 *   { sensitiveField: 'email' }
 * );
 * // → { fields: ['title', 'email'] }
 */
  public async resolvePermissionTemplates(permission: ProcessedPermission, context: Context = {}): Promise<ProcessedPermission> {
    const cacheKey = `permissionTemplates:${JSON.stringify(permission)}:${JSON.stringify(context)}`;
    
    try {
      // Try to get from Redis cache if enabled
      if (config.redis.enabled) {
        const cached = await getFromRedis(cacheKey);
        if (cached) {
          eventsLoggerHelper({
            message: 'Permission template cache hit',
            cacheKey
          }, 'permissionCache.log');
          return cached as ProcessedPermission;
        }
      }

      const resolved: ProcessedPermission = {
        ...permission,
        ...(permission.conditions && { 
          conditions: this._resolveTemplatesInObject(permission.conditions, context) 
        }),
        ...(permission.fields && {
          fields: permission.fields.map(f => 
            typeof f === 'string' && f.startsWith('${') && f.endsWith('}') 
              ? this._resolveTemplate(f, context) 
              : f
          )
        })
      };

      // Cache the resolved permissions if Redis is enabled
      if (config.redis.enabled) {
        await setToRedis(
          cacheKey,
          resolved,
          config?.authCASL?.schemaCacheTTL || 1800 // Use schemaCacheTTL or default to 30 minutes
        );
        eventsLoggerHelper({
          message: 'Permission template cache set',
          cacheKey,
          ttl: config?.authCASL?.schemaCacheTTL || 1800
        }, 'permissionCache.log');
      }

      return resolved;
    } catch (error) {
      eventsLoggerHelper({
        message: 'Permission template resolution error',
        error: (error as Error).message,
        stack: (error as Error).stack,
        cacheKey
      }, 'permissionErrors.log');
      
      throw error;
    }
  }

/**
 * Clears all permission-related caches stored in Redis.
 *
 * This includes:
 * - **`permissions:*`** keys — typically used to store resolved or
 *   precomputed permission checks.
 * - **`permissionTemplates:*`** keys — used for storing permission
 *   objects with resolved dynamic template variables.
 *
 * **Behavior:**
 * - If Redis is disabled (`config.redis.enabled === false`), the method
 *   exits immediately without attempting any operations.
 * - Keys are located using `findRedisKeys` with wildcard patterns.
 * - Matching keys are deleted via `deleteFromRedis`.
 * - All cache-clearing activity is logged to `permissionCache.log`.
 * - Errors are caught and logged to `redisErrors.log`.
 *
 * **Use Cases:**
 * - After updating global permission rules in the database.
 * - When template variable structures have changed.
 * - During maintenance or debugging to ensure no stale permissions remain.
 *
 * @returns {Promise<void>} Resolves once all relevant Redis keys have been removed
 *   (or immediately if Redis is disabled).
 *
 * @throws {never} This method handles and logs all errors internally; it does not rethrow.
 *
 * @example
 * // Clear all permission caches after updating roles
 * await clearPermissionCaches();
 * // Logs: { message: 'Cleared permission caches', permissionKeys: X, templateKeys: Y }
 *
 * @example
 * // With Redis disabled, this does nothing
 * config.redis.enabled = false;
 * await clearPermissionCaches(); // → no effect
 */
 public async clearPermissionCaches(): Promise<void> { 
    if (!config.redis.enabled) return; 
    
    try {
      const keys = await findRedisKeys('permissions:*');
      const templateKeys = await findRedisKeys('permissionTemplates:*');
      
      if (keys.length > 0) await deleteFromRedis(keys);
      if (templateKeys.length > 0) await deleteFromRedis(templateKeys);
      
      eventsLoggerHelper({
        message: 'Cleared permission caches',
        permissionKeys: keys.length,
        templateKeys: templateKeys.length
      }, 'permissionCache.log');
    } catch (error) {
      eventsLoggerHelper({
        message: 'Failed to clear permission caches',
        error: (error as Error).message
      }, 'redisErrors.log');
    }
  }

  //==========================================================================================
  // PRIVATE METHODS
  //==========================================================================================
    /**
   * Processes conditions object, handling template variables if allowed
   * @private
   */
  private _processConditions(conditions: Record<string, any>, allowTemplates: boolean): Record<string, any> | null {
    if (!conditions || typeof conditions !== 'object' || Array.isArray(conditions)) {
      return null;
    }

    const processed: Record<string, any> = {};
    for (const [key, value] of Object.entries(conditions)) {
      if (typeof value === 'string' && value.startsWith('${') && value.endsWith('}')) {
        if (!allowTemplates) {
          const errorMessage = logEnvBasedMsg(
            'Template variables are not allowed in conditions',
            'Invalid condition format'
          );
          throw AppError.BadRequest(errorMessage);
        }
        processed[key] = value; // Leave template as-is for runtime resolution
      } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        processed[key] = this._processConditions(value, allowTemplates); // Recursive for nested objects
      } else {
        processed[key] = value;
      }
    }

    return processed;
  }

  /**
   * Processes fields array, handling template variables if allowed
   * @private
   */
  private _processFields(fields: any[], allowTemplates: boolean): string[] {
    if (!Array.isArray(fields)) {
      const errorMessage = logEnvBasedMsg(
        'Fields must be an array',
        'Invalid fields format'
      );
      throw AppError.BadRequest(errorMessage);
    }

    return fields.map(field => {
      if (typeof field === 'string' && field.startsWith('${') && field.endsWith('}')) {
        if (!allowTemplates) {
          const errorMessage = logEnvBasedMsg(
            'Template variables are not allowed in fields',
            'Invalid field format'
          );
           throw AppError.BadRequest(errorMessage);
        }
        return field; // Leave template as-is
      }
      if (typeof field !== 'string') {
        const errorMessage = logEnvBasedMsg(
          `Field must be a string, got ${typeof field}`,
          'Invalid field type'
        );
         throw AppError.BadRequest(errorMessage);
      }
      return field;
    });
  }

    /**
   * Resolves templates in an object recursively
   * @private
   */
  private _resolveTemplatesInObject(obj: Record<string, any>, context: Context): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string' && value.startsWith('${') && value.endsWith('}')) {
        result[key] = this._resolveTemplate(value, context);
      } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        result[key] = this._resolveTemplatesInObject(value, context);
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  /**
   * Resolves a single template string
   * @private
   */
  private _resolveTemplate(template: string, context: Context): any {
    const path = template.slice(2, -1).trim();
    const value = path.split('.').reduce((obj, key) => obj?.[key], context);
    return value !== undefined ? value : null;
  }

}

export default new PermissionProcessor(); 