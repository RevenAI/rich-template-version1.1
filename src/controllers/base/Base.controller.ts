import { __debug, lg } from "@/config/others/debuggingConfig";
import { ModelName } from "@/types/business/business.type";
import { ResponsePayload } from "@/types/business/business.type";
import { eventsLoggerHelper, LogMessage } from "@/utils/helpers/eventsLogger.helper";
import { logEnvBasedMsg } from "@/utils/helpers/logEnvBasedMsg.helper";
import { AppError } from "@/utils/tools/appError";
import { Response, NextFunction } from "express";
import mongoose, { ClientSession, Model, Types } from "mongoose";
import { clearBusinessModelCache, ModelResult } from "@/models/BusinessModels.model";
import config, { isDevMode } from "@/config/appConfig";
import catchBlockErrors from "@/middlewares/global/catchBlockErrors";
import { AuthUser, TypeBusinessId, UserRole } from "@/types/users/IUsers.type";
import { getUserModels, UserModelResult, CacheOptions } from "@/models/users/getUserModels";
import { Request } from "express";
import { hasPermission } from "@/utils/tools/hasPermission";
import { userRoles } from "@/lib/userRoles";
import { formatString, sanitizeString } from "@/utils/helpers/validations.helper";
import abilityErrorHandler from "@/middlewares/CASL/abilityErrorHandler.middleware";
import { Actions, Subjects } from "@/services/CASL/authCaslData";
import { checkIsPermitted } from "@/services/CASL/custom/permission.service";
import { getSystemModels, SystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import { ModelNames } from "@/models/dbModels";
import { validators } from "@/utils/helpers/validators/validators.helper";
import { IBusiness } from "@/models/SYSTEM-DB/Business.model";
import { IRegPermit } from "@/models/SYSTEM-DB/RegPermit.model";
import { SendMailOptions } from "@/services/email/tools/email.tools";
import { ISystemSettings, ISystemSettingsModel } from "@/models/SystemSettings.schema";
import { ExtendedDocument, getModel, getModels, SingleModelResult } from "@/models/getModels";
import { emailQueueService } from "@/services/email/tools/queue.service";
import { emailTemplateService } from "@/services/email/templates/template.service";
import { runEmailValidation } from "@/utils/helpers/joi.helper";
import { AppSettingsNames, Flags, TypeAppSettingsNames } from "@/lib/common.lib";
import c from '@/lib/constants';
import userTools from "@/utils/helpers/others/userTools.helper";
import { toObjectId } from "@/utils/tools/idConverter";
import { waTools } from "@/services/whatsapp/whatsappTools";
import { WhatsAppDoc } from "@/models/WhatsApp/WhatsApp.schema";

const isDebugging = lg.log_in_controller.base;
const caslLogPath = config.logging.controllerErrors.caslLog
const GRAPH_API_VERSION = config.whatsapp.graphApiVersion;

export type BaseContext = { req: Request; res: Response; next: NextFunction };

export type ModelConfig = {
  name: string;
  isDiscriminator?: boolean;
  discriminatorFilter?: Record<string, any>;
};

interface LogContext {
  userId?: string;
  businessId?: string;
  ip: string;
  method: string;
  path: string;
  [key: string]: any;
}

/**
 * @class BaseController
 * @description Base controller class with integrated logging, environment-aware messaging,
 * and common authorization patterns for business-scoped operations.
 */
abstract class BaseController {
//class BaseController {
  protected modelName: ModelName;
  protected req: Request | null = null;
  protected res: Response | null = null;
  protected next: NextFunction | null = null;
  protected _logContext: LogContext = {
    userId: '',
    businessId: '',
    ip: '',
    method: '',
    path: '',
  };

  /**
   * Creates a new BaseController instance
   * @param {ModelName} modelName - Name of the model this controller manages
   */
  constructor(modelName: ModelName) {
    this.modelName = modelName;
    
  }

  /**
   * Set request context and initialize logging context
   * @param req - Express request object
   * @param res - Express response object
   * @param next - Express next middleware
   * @returns Context object
   * @example
   * this._setContext(req, res, next);
   */
  protected _setContext = (
    req: Request,
    res: Response,
    next: NextFunction
  ): BaseContext => {
    if (!req || !res || !next) {
      throw new Error('Missing context: req, res, or next is undefined or null');
    }

    this.req = req;
    this.res = res;
    this.next = next;

    this._logContext = {
      userId: req.user?._id?.toString() ?? '',
      businessId: req.businessContext?.id?.toString() ?? '',
      ip: req.ip ?? '',
      method: req.method ?? '',
      path: req.path ?? '',
    };

    return { req, res, next };
  }

 /**
 * Ensures that all required request context values are present before performing
 * business-specific operations.
 *
 * This validation checks:
 * - `req.businessContext.id` and `req.businessDb` for tenant-specific database access.
 * - `req.abilityService` and `req.ability` (if `checkCASLauth` is true) for authorization setup.
 *
 * Throws a `BadRequest` `AppError` if any required context is missing.
 * All errors are caught and passed to the internal error handler.
 *
 * @private
 * @param {Request} req - Express request containing business context and auth info.
 * @param {boolean} [checkCASLauth=true] - Whether to enforce CASL authorization checks.
 */
  protected _setRequestContext(req: Request, checkCASLauth: Flags = true) {
    try {
      if (!req.businessContext?.id || !req.businessDb) {
        throw AppError.BadRequest('Business context is required for tenant aware operations');
      }
  
      if (checkCASLauth) {
      if (!req.abilityService || !req.ability) {
        throw AppError.BadRequest('Authorization system not initialized');
      }  
      }
    } catch (error: any) {
      this._catchBlockErrors(error)
    }
  }
  
  /**
   * @private
   * Log messages to file with automatic context inclusion
   * @param {string|object} message - Message to log (string or object)
   * @param {string} [logFileName='app.log'] - Target log file
   * @example
   * await this._logToFile('Starting operation');
   * await this._logToFile({ action: 'update', id: '123' }, 'updates.log');
   */
  protected async _logToFile(message: LogMessage, logFileName: string = 'app.log'): Promise<void> {
    try {
      await eventsLoggerHelper(message, logFileName);
    } catch (error) {
      if (isDebugging) __debug(`Logging failed: ${error}`);
    }
  }

  /**
   * @protected
   * Get environment-appropriate client message
   * @param {string} devMsg - Detailed development message
   * @param {string} prodMsg - User-friendly production message
   * @returns {string} Environment-appropriate message
   * @example
   * const message = this._clientEnvBasedMsg(
   *   'Validation failed: Email already exists',
   *   'This email is already registered'
   * );
   */
  protected _clientEnvBasedMsg(devMsg: string, prodMsg: string): string {
    try {
      return logEnvBasedMsg(devMsg, prodMsg);
    } catch (error) {
      this._logToFile({
        error: 'Message resolution failed',
        devMsg,
        prodMsg,
        originalError: error instanceof Error ? error.message : String(error)
      }, 'errors.log');
      return 'An error occurred';
    }
  }

  /**
   * @description Simple helper to centralize error handling
   * @param {Error} error - Caught error object 
   * @param {ClientSession|null} [session=null] - MongoDB session (if in transaction)
   * @returns {Promise<void>}
   */
  protected async _catchBlockErrors(error: Error, session: ClientSession | null = null): Promise<void> {
    return await catchBlockErrors(error, this.res!, session); 
  }

/**
 * Protected method to retrieve user models with type safety and request context validation.
 * This is a wrapper around `getUserModels` that ensures the request context exists.
 * 
 * @template T - The type of the Mongoose model documents (defaults to any)
 * @param {UserRole | UserRole[]} roles - Single role or array of roles to get models for
 * @param {CacheOptions} [options={}] - Optional caching configuration:
 *   - `allowPartial` {boolean} - When true, returns successfully found models even if others are missing
 *   - `ignoreCache` {boolean} - When true, bypasses both Redis and memory caching
 * @returns {Promise<UserModelResult<T>>} Promise resolving to the model(s) and additional metadata
 * @throws {AppError} Throws error if request context is missing (400 Bad Request)
 * 
 * @example
 * // Basic usage with single role
 * class UserService {
 *   async getAdmins() {
 *     const { models } = await this._getUserModels(UserRole.ADMIN);
 *     return models.find({});
 *   }
 * }
 * 
 * @example
 * // Multiple roles with partial results allowed
 * class UserService {
 *   async getStaff() {
 *     const { models, missing } = await this._getUserModels(
 *       [UserRole.MANAGER, UserRole.STAFF],
 *       { allowPartial: true }
 *     );
 *     
 *     if (missing.length) {
 *       console.warn(`Missing models for roles: ${missing.join(', ')}`);
 *     }
 *     
 *     return {
 *       managers: await models[UserRole.MANAGER]?.find({}) || [],
 *       staff: await models[UserRole.STAFF]?.find({}) || []
 *     };
 *   }
 * }
 * 
 * @example
 * // Force fresh model resolution (bypass cache)
 * class UserService {
 *   async refreshUserModels() {
 *     const { models } = await this._getUserModels(
 *       UserRole.CUSTOMER,
 *       { ignoreCache: true }
 *     );
 *     return models.find({});
 *   }
 * }
 * 
 * @example
 * // Type-safe usage with custom interface
 * interface IAdminUser {
 *   name: string;
 *   permissions: string[];
 * }
 * 
 * class UserService {
 *   async getAdminUsers(): Promise<IAdminUser[]> {
 *     const { models } = await this._getUserModels<IAdminUser>(UserRole.ADMIN);
 *     return models.find({}).select('name permissions');
 *   }
 * }
 */
protected async _getUserModels<T extends Record<string, any> = any>(
  roles: UserRole | UserRole[],
  options: CacheOptions = {}
): Promise<UserModelResult<T>> {
  if (!this.req) {
    throw AppError.BadRequest('Missing request context');
  }

  return await getUserModels<T>(this.req, roles, options);
}

/**
 * Retrieves business models using the standardized module methods.
 * Provides a controller-level wrapper around getModels with request-specific error handling.
 * 
 * @template T - The Mongoose document type that extends ExtendedDocument (defaults to ExtendedDocument)
 * @param {string|string[]} modelNames - Single model name or array of model names to retrieve
 * @param {CacheOptions} [options] - Optional cache configuration
 * @returns {Promise<ModelResult<T>>} Resolved models and business context containing:
 *   - models: The resolved model(s) (single Model or Record of Models)
 *   - missing: Array of model names that couldn't be resolved  
 *   - businessObjId: The business context ObjectId
 *
 * @throws {AppError} With specific error codes:
 *   - NOT_FOUND when request context is missing
 *   - Original error from getModels or INTERNAL_SERVER_ERROR
 *
 * @example <caption>Get single model</caption>
 * // In controller method:
 * const { models: UserModel } = await this._getModels<IUser>('User');
 * const activeUsers = await UserModel.find({ isActive: true });
 *
 * @example <caption>Get multiple models</caption> 
 * // In controller method:
 * const { models } = await this._getModels(['User', 'Business']);
 * const [users, businesses] = await Promise.all([
 *   models.User.find({}),
 *   models.Business.find({})
 * ]);
 *
 * @example <caption>With cache options</caption>
 * // Force fresh model resolution
 * const result = await this._getModels('Product', { ignoreCache: true });
 * const featuredProducts = await result.models.find({ isFeatured: true });
 */
protected async _getModels<T extends ExtendedDocument = ExtendedDocument>(
  modelNames: string | string[],
  options: CacheOptions = {}
): Promise<ModelResult<T>> {
  if (!this.req) {
    throw AppError.NotFound('Request context not available');
  }

  try {
    return await getModels<T>(this.req, modelNames, options);
  } catch (error) {
    await this._logToFile({ 
      error: 'Model resolutio(req, modelInput)n failed',
      modelNames: Array.isArray(modelNames) ? modelNames : [modelNames],
      originalError: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString()
    }, 'model-errors.log');

    throw error instanceof AppError 
      ? error 
      : AppError.InternalServerError('Failed to resolve models');
  }
}

/**
 * Convenience method for retrieving a single business model.
 * Provides a controller-level wrapper around getModel with request-specific error handling.
 *
 * @template T - The Mongoose document type that extends ExtendedDocument (defaults to ExtendedDocument) 
 * @param {string} modelName - The name of the model to retrieve
 * @param {CacheOptions} [options] - Optional cache configuration
 * @returns {Promise<SingleModelResult<T>>} Resolved model and business context containing:
 *   - model: The resolved Mongoose model
 *   - missing: Array of missing model names (empty for single model)
 *   - businessObjId: The business context ObjectId
 *
 * @throws {AppError} With specific error codes:
 *   - NOT_FOUND when request context is missing  
 *   - Original error from getModel or INTERNAL_SERVER_ERROR
 *
 * @example <caption>Basic usage</caption>
 * // In controller method:
 * const { model: ProductModel } = await this._getModel<IProduct>('Product');
 * const featuredProducts = await ProductModel.find({ isFeatured: true });
 *
 * @example <caption>With error handling</caption>
 * try {
 *   const { model: OrderModel } = await this._getModel<IOrder>('Order');
 *   const recentOrders = await OrderModel.find().sort({ createdAt: -1 }).limit(10);
 * } catch (error) {
 *   // Handle specific error cases
 * }
 *
 * @example <caption>With cache disabled</caption>
 * // Get fresh model instance ignoring cache
 * const { model: AuditModel } = await this._getModel<IAudit>('Audit', { ignoreCache: true });
 * const latestAudits = await AuditModel.find().sort({ date: -1 });
 */
protected async _getModel<T extends ExtendedDocument = ExtendedDocument>(
  modelName: string,
  options: CacheOptions = {}
): Promise<SingleModelResult<T>> {
  if (!this.req) {
    throw AppError.NotFound('Request context not available');
  }

  try {
    return await getModel<T>(this.req, modelName, options);
  } catch (error) {
    await this._logToFile({
      error: 'Model resolution failed',
      modelNames: [modelName],
      originalError: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString()
    }, 'model-errors.log');

    throw error instanceof AppError 
      ? error 
      : AppError.InternalServerError('Failed to resolve model');
  }
}
  
/**
 * Clears cache for business models
 * @param {string | string[]} modelNames - Model name(s) to clear cache for
 * @throws {AppError} If business context is missing
 */
protected async _clearBusinessModelCache(modelNames: string | string[]): Promise<void> {
  const businessId = this.req?.businessContext?.id;

  if (!businessId) {
    throw AppError.NotFound(this._clientEnvBasedMsg(
      'Missing business context ID in request object',
      'Business context not found.' 
    ));
  }

  try {
    await clearBusinessModelCache(businessId, modelNames);
  } catch (error) {
    this._debug({
      name: `Failed to clear cache for ${modelNames}`, 
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}

/**
  * Debug logging helper
  * @param {object} debugInfo - Debug information to log
  */
protected _debug(debugInfo: { name: string; error: any }): void {
  if (isDebugging) {
    __debug({
        name: debugInfo.name,
        error: debugInfo.error
    });
  }
}

/**
  * Standard response handler
  * @param {Object} params - Response parameters
  * @param {Response} params.res - Express response object
  * @param {number} [params.statusCode=200] - HTTP status code
  * @param {string} [params.message='Success'] - Response message
  * @param {any} [params.data=null] - Response data
  * @param {any} [params.meta=null] - Metadata
  * @param {string} [params.error=null] - Error message
  * @param {string} [params.stack=null] - Error stack trace
  * @returns {Response} The Express response
  */
protected _sendResponse({
  res,
  statusCode = 200,
  message = 'Success',
  data = null,
  meta = null,
  error = null,
  stack = null
}: {
  res: Response;
  statusCode?: number;
  message?: string;
  data?: any;
  meta?: any;
  error?: string | null;
  stack?: string | null;
}): Response<ResponsePayload> {
  const responsePayload: ResponsePayload = {
    statusCode,
    status: statusCode < 400 ? 'success' : 'error',
    message,
    ...(data !== null && { data }),
    ...(meta && { meta })
  };

  if (statusCode >= 400) {
    responsePayload.error = error || message;
    if (isDevMode && stack) {
      responsePayload.stack = stack;
    }
  }

  res.setHeader('Content-Type', 'application/json');

  if (statusCode === 200 && res.req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, max-age=60');
  }

  return res.status(statusCode).json(responsePayload);
}

  /**
   * @desc Validate permistion get from request headers or request body
   * @param key 
   * @package keyLen - Optional - If not provided, default to 200
   * @returns {boolean} - true if validated, false otherwise.
   */
  protected _isValidPermitKey(key: string, keyLen: number = 200): boolean {
    return typeof key === 'string' && 
           key.length > 0 && 
           key.length <= keyLen && 
           /^[\w-]+$/.test(key); // \w = [a-zA-Z0-9_]
  }

   /**
   * Verifies if the current user's role is included in the permitted roles.
   *
   * @param permittedRoles - List of allowed roles (must be a non-empty array).
   * @returns Promise resolving to `true` if permitted, otherwise `false`.
   * @throws {AppError} If the user role is missing, invalid, or the permitted roles array is invalid.
   *
   * @example
   * const isAdmin = await this._isPermitted([userRoles.ADMIN]);
   * if (!isAdmin) throw AppError.Forbidden('You do not have access to this resource.');
   */
   protected  async _isPermitted(permittedRoles: UserRole[]): Promise<boolean> {
        try {
          const userRole = this.req?.user?.role;
          if (!userRole) {
            throw AppError.NotFound('User role not found');
          }

          this.isSystemRoleOrThrow(userRole, this._clientEnvBasedMsg);
          if (!Array.isArray(permittedRoles) || permittedRoles.length === 0) {
            throw AppError.BadRequest('Invalid: Permitted roles must be a non-empty array');
          }
          return hasPermission(permittedRoles, userRole);
        } catch (error: any) {
          await this._logToFile({
            error: 'Permission check failed',
            permittedRoles,
            userRoles: this.req ? this.req.user?.role : 'unknown',
            originalError: error.message
          }, 'auth.log');
          throw error;
        }
      }

    /**
     * Checks user permissions via CASL ability.
     *
     * @param action - The action to check (e.g., 'create', 'read', 'update', 'delete').
     * @param subject - The subject type (model or resource name).
     * @param subjectInstance - Optional specific instance of the subject.
     * @param context - Optional additional context (defaults to the current request).
     * @returns Promise resolving to `true` if permitted, otherwise throws.
     * @throws {AppError} If ability service is unavailable or check fails.
     *
     * @example
     * // Check if user can update a specific user instance
     * const canUpdate = await this._can('update', 'User', userInstance);
     */
      protected async _can(
        action: Actions, 
        subject: Subjects, 
        subjectInstance = null,
        context = null
      ) {
        try {
          if (!this.req?.ability) {
            throw AppError.InternalServerError('Ability service unavailable');
          }
          return checkIsPermitted(
            this.req.ability,
            action,
            subject,
            subjectInstance,
            context || this.req
          );
        } catch (error: any) {
          await this._logToFile({
            error: 'Ability check failed',
            action,
            subject,
            originalError: error.message
          }, caslLogPath);
          throw error;
        }
      }

    /**
     * Ensures the current user has admin-level access.
     *
     * @throws {AppError.Forbidden} If the user lacks admin or business owner privileges.
     * @returns {Promise<void>} Resolves if access is granted; otherwise throws.
     *
     * @example
     * // Usage example in a controller method
     * await this._hasAdminPermission();
     * // Proceed with admin-only logic
     */
    protected async _hasAdminPermission(): Promise<void> {
          if (!await this._isPermitted([userRoles.ADMIN])) {
            throw AppError.Forbidden(`Access denied: Insufficient privileges. ${formatString(userRoles.ADMIN, 1)} required.`);
        }
      }

      /**
     * Ensures the current user has master admin privileges.
     *
     * Checks both role-based permission and the master admin flag.
     *
     * @throws {AppError.Forbidden} If the user is not master admin or lacks required roles.
     * @returns {Promise<void>} Resolves if access is granted; otherwise throws.
     *
     * @example
     * // Usage example in a controller method
     * await this._hasMasterAdminPermission();
     * // Proceed with master-admin-only logic
     */
    protected async _hasMasterAdminPermission(): Promise<void> {
        if (!await this._isPermitted([userRoles.ADMIN, userRoles.BUSINESS_OWNER])) {
            throw AppError.Forbidden(`Access denied: Insufficient privileges. ${formatString(userRoles.ADMIN, 1)} required.`);
        }
        if (!userTools.isMasterAdmin(this.req?.user as AuthUser)) {
            throw AppError.Forbidden(`Access denied: Insufficient privileges. Master admin required.`);
        }
      }

 /**
   * Standard error handler with integrated logging
   * @param {Error} error - Caught error
   * @param {Object} req - Express request
   * @param {Object} res - Express response
   * @param {Function} next - Next middleware
   * @example
   * try {
   *   // ... operation
   * } catch (error) {
   *   this._handleError(error, req, res, next);
   * }
   */
  protected _handleError(error: any, req: Request, res: Response, next: NextFunction) {
    this._logToFile({
      error: error.message,
      stack: error.stack,
      statusCode: error.statusCode || 500,
      ...this._logContext
    }, 'errors.log');
    return abilityErrorHandler(error, req, res, next);
  }

/**
 * Fetches the application settings from the system default database
 * (Not tenant-aware - retrieves system-wide settings)
 *
 * @param {SettingsName} settingName - Optional name of the settings to retrieve. Defaults to 'default'
 * @returns {Promise<InstanceType<SystemModels['AppSettings']>>} The app settings document
 * @throws {AppError} 404 - If settings not found
 * @throws {AppError} 500 - If database operation fails
 *
 * @example
 * const systemSettings = await this._getAppSettings();
 */
protected async _getAppSettings(
  settingName: TypeAppSettingsNames = AppSettingsNames.DEFAULT_SETTINGS
): Promise<InstanceType<SystemModels['AppSettings']>> {
  try {
    const { AppSettings } = getSystemModels(['AppSettings']);

    const appSettings = await AppSettings.findOne({ settingsName: settingName });

    if (!appSettings) {
      throw AppError.NotFound('System app settings not found');
    }

    return appSettings;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw AppError.InternalServerError('Failed to fetch system app settings');
  }
}

/**
 * Retrieves the system settings model and (optionally) the document for the current business context.
 * If `fetchSettings` is true, it queries for the settings document and throws if not found.
 * Otherwise, only the model and business ID are returned.
 *
 * @template T - Optional generic for the settings document type (defaults to ISystemSettings)
 * @param {boolean} fetchSettings - Whether to also fetch the settings document (default: false)
 * @returns {Promise<{
*   model: ISystemSettingsModel;
*   doc: T | null;
*   businessObjId: TypeBusinessId;
* }>} An object containing:
*   - `model`: The Mongoose model for system settings
*   - `doc`: The settings document if `fetchSettings` is true, otherwise null
*   - `businessObjId`: The business ObjectId (tenantId)
*
* @throws {AppError} With specific error codes:
*   - NOT_FOUND if the settings document is requested but not found
*   - INTERNAL_SERVER_ERROR for unexpected failures
*
* @example <caption>Fetch model only</caption>
* const { model } = await this._getBusinessSettings(); // settings document is not fetched
*
* @example <caption>Fetch model and document</caption>
* const { model, doc } = await this._getBusinessSettings(true); // throws if doc not found
* 
* @example <caption>Fetch all the return model, document and the businessObjId</caption>
* const { model, doc } = await this._getBusinessSettings(true); // throws if doc not found
*/
protected async _getBusinessSettings<T extends ISystemSettings = ISystemSettings>(
 fetchSettings: boolean = false
): Promise<{
 model: ISystemSettingsModel;
 doc: T | null;
 businessObjId: TypeBusinessId;
}> {
 try {
   const { model, businessObjId } = await this._getModel<ISystemSettings & Record<string, unknown>>(
     ModelNames.SYSTEM_SETTINGS
   );

   const SettingsModel = model as unknown as ISystemSettingsModel;

   let settingsDoc: T | null = null;

   if (fetchSettings) {
     settingsDoc = await SettingsModel.findOne({ tenantId: businessObjId }).lean() as T | null;

     if (!settingsDoc) {
       throw AppError.NotFound('Settings document not found for current business');
     }
   }

   return {
     model: SettingsModel,
     doc: settingsDoc,
     businessObjId
   };
 } catch (error) {
   if (error instanceof AppError) throw error;

   throw AppError.InternalServerError('Failed to retrieve business settings');
 }
}

/**
 * Wrapper to validate Mongoose model context or business object ID using the shared validators tool.
 *
 * @template T - The Mongoose model type
 * @param models - A single model, array of models, or null/undefined
 * @param businessObjId - Optional ObjectId to validate
 * @returns Object containing normalized models and validated businessObjId
 *
 * @example
 * const { models } = this._validateModelContext(UserModel);
 *
 * @example
 * const { models } = this._validateModelContext([UserModel, ProductModel]);
 *
 * @example
 * const { businessObjId } = this._validateModelContext(null, someObjId);
 *
 * @example
 * const context = this._validateModelContext([UserModel], someObjId);
 */
protected _validateModelContext<T>(
  models: Model<T> | Model<T>[] | null | undefined,
  businessObjId?: Types.ObjectId
): {
  models: Model<T>[];
  businessObjId?: Types.ObjectId;
} {
  return validators.validateModelContext(models, businessObjId);
}

/**
 * Retrieves a list of approved businesses with their display names and slugs
 * for use in frontend dropdowns or selectors.
 *
 * @returns {Promise<{ label: string; value: string }[]>}
 */
protected async _getAppBusinessList(): Promise<{ label: string; value: string }[]> {
  try {
    const Business = getSystemModels(ModelNames.BUSINESS);
    this._validateModelContext(Business);

    const businesses = await Business.find({ isApproved: true })
      .select('name slug')
      .sort({ name: 1 }) // Sort alphabetically (ASC)

    return businesses.map((b) => ({
      label: b.name,
      value: b.slug,
    }));
  } catch (error: any) {
    this._catchBlockErrors(error);
    return []; // Optional: avoid unhandled return type
  }
}

/**
 * Fetches a business by its slug.
 *
 * @param {string} slug - The unique slug identifier for the business
 * @returns {Promise<IBusiness>} - The found business document
 * @throws {AppError} 404 - If business is not found
 */
protected async _getBusinessBySlug(slug: string): Promise<IBusiness> {
  try {
    if (!slug || typeof slug !== 'string') {
      throw AppError.BadRequest('Business slug is required and must be a string');
    }

    const { Business } = getSystemModels(['Business']);
    this._validateModelContext(Business);

    const business = await Business.findOne({ slug, isApproved: true });
    
    if (!business) {
      throw AppError.NotFound(this._clientEnvBasedMsg(
        `Business with slug '${slug}' not found`, 
        `'Business not found or not approved'`,
      ));
    }
    
    return business;
  } catch (error: any) {
    this._catchBlockErrors(error);
    throw error; // rethrow if _catchBlockErrors doesn’t end the flow
  }
}

/**
 * Extracts the role part from a passkey string in the format: PREFIX-ROLE-SUFFIX.
 *
 * @param {string} passkey - The passkey string (e.g., "746416-CUSTOMER-223427").
 * @returns {string | null} The extracted role if the format is valid, otherwise null.
 *
 * @example
 * const role = this.extractRoleFromPasskey("746416-STAFF-889321");
 * // role === "STAFF"
 */
protected _extractRoleFromPasskey(passkey: string): string | null {
  const parts = passkey.split("-");
  return parts.length === 3 ? parts[1] : null;
}

 /**
 * Validates and normalizes a given user role.
 *
 * @protected
 * @param {UserRole} role - The role to validate.
 * @param {number} [MAX_ROLE_LENGTH=200] - Maximum allowed length for the role string.
 * @returns {UserRole} The sanitized and validated user role.
 * @throws {AppError} If the role is invalid or unrecognized.
 *
 * @example
 * const role = this.validateRole(req.body.role); // Will throw if invalid
 */
 protected _validateRole(role: UserRole, MAX_ROLE_LENGTH: number = 200): UserRole {
  if (!role) {
    throw AppError.NotFound('Missing required argument. Role is _validateRole');
  }
  const normalizedRole = sanitizeString(formatString(role, 3)) as UserRole;

  const isInvalidRole = (value: UserRole): boolean =>
    !Object.values(userRoles).includes(value) || value.length > MAX_ROLE_LENGTH;

  if (isInvalidRole(normalizedRole)) {
    throw AppError.BadRequest('Invalid or unrecognized user role provided.');
  }

  return normalizedRole; 
}

/**
 * @typedef {'admin'|'manager'|'user'} UserRole - Possible user roles for permissions
 */

/**
 * Retrieves the assigned role for a user based on their email from the permission registry.
 * If no role is found in the registry, attempts to extract it from the provided passkey.
 * Always returns the role in lowercase.
 * 
 * @param {string} email - The email address to look up in the permission registry.
 * @param {string} passkey - The fallback passkey (e.g., "123456-CUSTOMER-789101") to extract role from.
 * @returns {Promise<UserRole>} The assigned role for the user (always in lowercase).
 * 
 * @throws {AppError} 
 *   - BAD_REQUEST (400) if email is invalid.
 *   - NOT_FOUND (404) if no permission record exists for the email and no valid passkey.
 *   - UNPROCESSABLE_ENTITY (422) if both the permission and passkey lack a valid role.
 *   - INTERNAL_SERVER_ERROR (500) for unexpected failures.
 * 
 * @example
 * const role = await this._getRoleForPermission('user@example.com', '123456-CUSTOMER-789101');
 * console.log(role); // "customer"
 */
protected async _getRoleForPermission(email: string, passkey: string): Promise<UserRole> {

  try {
    if (!email || typeof email !== 'string') {
      throw AppError.BadRequest('Invalid email address provided');
    }

    const validEmail = runEmailValidation(email);
    const { RegPermit } = await getSystemModels([ModelNames.REG_PERMIT]);

    if (!RegPermit) {
      throw AppError.InternalServerError('Permission system unavailable');
    }

    const permitted = await RegPermit.findOne({ email: validEmail }).select('role').lean();

    if (permitted?.role) {
      return permitted.role.toLowerCase() as UserRole;
    }

    // If role not found in permission, extract from passkey
    const extractedRole = this._extractRoleFromPasskey(passkey);
    if (!extractedRole) {
      throw AppError.UnprocessableEntity(
        `No role assigned in permission registry and invalid passkey format for email: ${validEmail}`
      );
    }

    return extractedRole.toLowerCase() as UserRole;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw AppError.InternalServerError(
      'Failed to retrieve user role',
      error instanceof Error ? error.message : undefined
    );
  }
}

/**
 * Get a user's role from a pre-authorization record using email and optional passkey.
 * Useful for determining the role before registration.
 *
 * @param req - Express request object with `email` and optional `passkey` in the body.
 * @returns An object containing the resolved `role`.
 * @throws {AppError} If `email` is missing or invalid.
 *
 * @example
 * // POST body: { email: "jane@example.com", passkey: "746416-STAFF-121447" }
 * const { role } = await this._getUserRoleFromPreAuthRecord(req);
 */
protected async _getUserRoleFromPreAuthRecord(req: Request): Promise<{ role: UserRole }> {
  if (!req.body?.email) {
    throw AppError.BadRequest('Email is required');
  }

  const { email, passkey = '' } = req.body;

  const role = await this._getRoleForPermission(email, passkey);

  return { role };
}

/**
 * Resolves the effective user context — either from manual override or authenticated session.
 *
 * This method supports two scenarios:
 * 1. **Manual Override**: An authenticated user (e.g. admin) provides both `userRole` (in `req.body`) and `id` (in `req.params`)
 *    to act on behalf of another user (e.g. updating a customer).
 * 2. **Authenticated Fallback**: If no manual context is provided, the method assumes the authenticated user is acting for themselves.
 *
 * @private
 * @param {Request} req - The Express request object containing user, body, and params.
 * @returns {{ userRole: UserRole; userId: Types.ObjectId }} - The resolved user role and ID.
 * @throws {AppError} If neither manual context nor authenticated user context is valid.
 *
 * @example
 * // Case 1: Admin updating a customer
 * req.body.userRole = 'customer';
 * req.params.id = '64f1c2e9a2b3c4d5e6f7g8h9';
 * const { userRole, userId } = this.identifyRequestUser(req);
 *
 * @example
 * // Case 2: Authenticated user acting for self
 * const { userRole, userId } = this.identifyRequestUser(req);
 */
protected identifyRequestUser(req: Request): { userRole: UserRole; userId?: Types.ObjectId } {
  const authenticatedUser = req.user;
  const manualId = req.params?.userId;
  const rawManualRole = req.body?.userRole;

  let manualRole: UserRole | undefined;

  // Validate role only if it's provided
  if (rawManualRole) {
    manualRole = this._validateRole(rawManualRole);
  }

  // Case 1: Manual override — both role and ID must be provided
  //this works in case the current prilege user will perform 
  //operations on other users
  if (manualRole && manualId) {
    this._isValidObjectId(manualId); //Throws if invalid
    console.log({
      path: '[BaseController @ identifyRequestUser] Manual',
      userRole: manualRole,
      userId: toObjectId(manualId),
    });

    return {
      userRole: manualRole,
      userId: toObjectId(manualId),
    };
  }

  //Case 2: Manual Overide - Get only only
  //For example prilege user (e.g admin) to fetch all users (with or without) pagination
  //only requires role and id isn't needed in that scenario
    if (manualRole && !manualId) {
    console.log({
      path: '[BaseController @ identifyRequestUser] Manual Role only',
      userRole: manualRole,
    });

    return {
      userRole: manualRole,
    };
  }

  //ensure strict compatibility between default db (where admin model is found)
  //and multi-tenant db where other models are found
  this.checkRoleDbCompatibility(authenticatedUser?.role as UserRole, req);

  // Case 3: Fallback to authenticated user
  if (authenticatedUser?.role && authenticatedUser?._id) {
      console.log({
      path: '[BaseController @ identifyRequestUser] From Req',
      userRole: authenticatedUser.role,
      userId: authenticatedUser._id,
    });
    return {
      userRole: authenticatedUser.role,
      userId: authenticatedUser._id,
    };
  }

  // Case 3: Invalid context — neither manual nor authenticated
  throw AppError.BadRequest(
    'User context is missing. Provide both role and ID manually, or ensure the user is authenticated.'
  );
}

/**
 * Sends an email using a rendered template and queues it for asynchronous delivery via Bull.
 * 
 * This method compiles the specified Pug template with provided dynamic data,
 * then queues the email using a retryable job mechanism via `emailQueueService`.
 * 
 * @param {SendMailOptions} options - Email options including recipient, subject, template name, and template data.
 * @param {string | string[]} options.to - Recipient email address(es).
 * @param {string} options.subject - Subject line of the email.
 * @param {string} options.templateName - Name of the Pug template to render.
 * @param {object} [options.templateData] - Dynamic data to pass into the Pug template.
 * 
 * @throws {AppError.BadRequest} If `to` or `templateName` is missing.
 * @throws {AppError.ServiceUnavailable} If template rendering or queuing fails.
 * 
 * @example
 * await this._sendMail({
 *   to: 'jane@example.com',
 *   subject: 'Verify Your Account',
 *   templateName: 'account-verification',
 *   templateData: {
 *     name: 'Jane Doe',
 *     verificationUrl: 'https://yourapp.com/verify?token=abc123',
 *     expiryHours: 24,
 *   }
 * });
 */
public async _sendMail(options: SendMailOptions): Promise<void> {
  try {
    const { to, subject, templateName, templateData } = options;

    if (!to || !templateName) {
      throw AppError.BadRequest('Missing email recipient or template name.');
    }

    const { html, text } = await emailTemplateService.renderTemplate(templateName, templateData || {});

    const emailJobData = {
      to,
      subject: subject || 'No Subject',
      html,
      text,
    };

    emailQueueService.addEmailJob(emailJobData);
  } catch (error) {
    if (error instanceof AppError) throw error;

    const recipient = Array.isArray(options.to) ? options.to.join(', ') : options.to;
    const template = options.templateName || 'unknown';
    const baseMessage = `Failed to queue ${template} email to ${recipient}`;

    const fullMessage = error instanceof Error
      ? `${baseMessage}: ${error.message}`
      : baseMessage;

    throw AppError.ServiceUnavailable(fullMessage);
  }
}

/**
 * Retrieves user permission data from the RegPermit model.
 *
 * This method supports three overloads:
 * 
 * - Provide only `phone`: returns **all** users with that phone number.
 * - Provide `phone` and `email`: returns a **specific** user that matches both.
 * - Provide only `email`: returns a **specific** user that matches the email.
 *
 * @param {string} phone - The phone number to match (can be used to fetch one or many).
 * @param {string} [email] - Optional email address for more specific matching.
 *
 * @returns {Promise<IRegPermit | IRegPermit[]>} - A single permission record if `email` is provided, 
 * otherwise an array of matching users by `phone`.
 *
 * @throws {AppError} - Throws `AppError.NotFound` if no matching user(s) are found or model is unavailable.
 *
 * @example
 * // Get a specific permission user by both phone and email
 * const permission = await _getPermissionData('08123456789', 'user@example.com');
 *
 * @example
 * // Get a specific permission user by email only
 * const permission = await _getPermissionData('', 'user@example.com');
 *
 * @example
 * // Get all permission users by phone
 * const allPermissions = await _getPermissionData('08123456789');
 */
protected async _getPermissionData(phone: string, email: string): Promise<IRegPermit>;
protected async _getPermissionData(phone: string): Promise<IRegPermit[]>;
protected async _getPermissionData(phone: '', email: string): Promise<IRegPermit>;
protected async _getPermissionData(phone: string, email?: string): Promise<IRegPermit | IRegPermit[]> {
  const RegPermitModel = getSystemModels(ModelNames.REG_PERMIT);
  if (!RegPermitModel) {
    throw AppError.NotFound('Permission model not found');
  }

  // Case: email only
  if (email && !phone) {
    const permission = await RegPermitModel.findOne({ email });
    if (!permission) {
      throw AppError.NotFound(`No permission found for ${email}.`);
    }
    return permission;
  }

  // Case: both phone and email
  if (email && phone) {
    const permission = await RegPermitModel.findOne({ phone, email });
    if (!permission) {
      throw AppError.NotFound(`No permission found for ${phone} and ${email}.`);
    }
    return permission;
  }

  // Case: phone only
  const permissions = await RegPermitModel.find({ phone });
  if (!permissions.length) {
    throw AppError.NotFound(`Permissions not found for ${phone}.`);
  }
  return permissions;
}

/**
 * Validates if the provided ID is a valid Mongoose ObjectId
 * @param {Types.ObjectId | string} id - The ID to validate (can be ObjectId instance or string)
 * @returns {boolean} Returns true if the ID is valid
 * @throws {AppError} Throws a BadRequest error (400) if the ID is invalid
 * @protected
 * @example
 * // Valid usage
 * _ensureValidObjectId('507f1f77bcf86cd799439011'); // returns true
 * 
 * // Throws error
 * _ensureValidObjectId('invalid-id'); // throws AppError.BadRequest
 */
protected _isValidObjectId(id: Types.ObjectId | string): boolean {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw AppError.BadRequest('Invalid Id provided');
  }
  return true; 
}

/**
 * Checks if a given role name exists in the system roles.
 * Throws an error if the role is not recognized.
 *
 * @param roleName - The role name to check (already sanitized if needed).
 * @param clientEnvMsg - Optional function to format environment-specific messages
 *                       for different environments (dev/prod).
 * @throws {AppError} - If the role name does not match any predefined system role.
 * @returns {void} - This method does not return a value; it throws on invalid input.
 */
protected isSystemRoleOrThrow(
  roleName: UserRole,
  clientEnvMsg?: (devMsg: string, prodMsg: string) => string
): void {
  const systemRoles = new Set(
    Object.values(c.ROLES).map(r => formatString(r, 3) as UserRole)
  );

  const formatRoleName = formatString(roleName, 3) as UserRole;
  if (!systemRoles.has(formatRoleName)) {
    throw AppError.BadRequest(
      clientEnvMsg
        ? clientEnvMsg(
            `Invalid role name provided: "${roleName}". It does not match any predefined roles in the system.`,
            'Role name not accepted. Please provide a valid system-defined role name.'
          )
        : `Invalid role name provided: "${roleName}".`
    );
  }
}

/**
 * Returns the authorization subject/model associated with a given user role.
 * Maps custom or non-model roles (e.g., 'manager') to an existing subject.
 * 
 * @param {keyof typeof userRoles} role - The user role to get the subject for.
 * @returns {Subjects} The corresponding authorization subject/model.
 * @throws {Error} If the role has no associated subject mapping.
 *
 * @example
 * const subject = this.determineSubjectByRole(userRoles.MANAGER);
 * // subject === 'Staff'
 */
protected determineSubjectByRole(role: UserRole): Subjects {
  const roleToSubjectMap: Record<string, Subjects> = {
    [userRoles.ADMIN]: ModelNames.ADMIN,
    [userRoles.BUSINESS_OWNER]: ModelNames.BUSINESS_OWNER,
    [userRoles.CUSTOMER]: ModelNames.CUSTOMER,
    [userRoles.STAFF]: ModelNames.STAFF,
    [userRoles.MANAGER]: ModelNames.STAFF,  //Manager maps to Staff
  };

  const subject = roleToSubjectMap[role];
  if (!subject) {
    throw AppError.BadRequest(`No subject defined for role: ${role}`);
  }
  return subject;
}

/**
 * Prevents admin route being accessed from restricted routes.
 *
 * @param {UserRole} role - The role to check.
 * @throws {AppError} If the role is admin.
 */
//protected protectAdminResources(role: UserRole): void {
//  if (userTools.isAdmin(role)) {
//    throw AppError.Forbidden(
//      'Access denied: Admin-specific resources cannot be accessed through this route.'
//    );
//  }
//}

/**
 * Validates that the provided user role is allowed within the current database context.
 *
 * - **Admin roles** are only available in the default (global) database.
 * - If a `businessSlug` is present, the request is operating in a tenant database.
 *
 * @protected
 * @param {UserRole} role - The role to validate.
 * @param {Request} req - The Express request object containing `businessContext`.
 * @throws {AppError} If the role is not permitted in the current database context.
 *
 * @example
 * // Will throw if `role` is 'admin' and `businessSlug` is set
 * this.checkRoleDbCompatibility ('admin', req);
 */
protected checkRoleDbCompatibility(role: UserRole, req: Request): void {
  const businessSlug = req.businessContext?.id;
  if (userTools.isAdmin(String(role) as UserRole) && businessSlug) {
    throw AppError.BadRequest(
      `Role "${role}" is not available in tenant database "${businessSlug}". Ensure you provide a role for multi-tenant aware operations`
    );
  }
}


/**
 * @private
 * @method _getWhatsAppConfig
 * @description Retrieves the active WhatsApp configuration for the current business context
 * and provides all relevant Graph API endpoints for a rich app.
 *
 * This includes URLs for sending messages, accessing media, fetching individual messages,
 * and retrieving the WhatsApp Business Profile.
 *
 * @returns {Promise<{
 *   config: WhatsAppDoc;
 *   endpoints: {
 *     messagesUrl: string;
 *     mediaUrl: string;
 *     profileUrl: string;
 *     messageById: (messageId: string) => string;
 *   };
 * }>} Active WhatsApp configuration along with pre-constructed Graph API endpoints.
 *
 * @throws {AppError.NotFound} If no active WhatsApp configuration exists or business context is unavailable.
 * @throws {AppError.InternalServerError} If required context is missing or retrieval fails.
 *
 * @example
 * const { config, endpoints } = await this._getWhatsAppConfig();
 * console.log(config.phoneNumberId);        // -> "1234567890"
 * console.log(endpoints.messagesUrl);       // -> "https://graph.facebook.com/v20.0/1234567890/messages"
 * console.log(endpoints.mediaUrl);          // -> "https://graph.facebook.com/v20.0/1234567890/media"
 * console.log(endpoints.profileUrl);        // -> "https://graph.facebook.com/v20.0/1234567890/whatsapp_business_profile"
 * console.log(endpoints.messageById("MSGID")); // -> "https://graph.facebook.com/v20.0/MSGID"
 */
protected async _getWhatsAppConfig(): Promise<{
  config: WhatsAppDoc;
  endpoints: {
    messagesUrl: string;
    mediaUrl: string;
    profileUrl: string;
    messageById: (messageId: string) => string;
  };
}> {
  try {
    // Ensure request has business database context
    if (!this.req?.businessDb) {
      throw AppError.InternalServerError('Missing business database context');
    }

    // Retrieve WhatsApp model and business object ID
    const { businessObjId } = await waTools.getWhatsAppModel(this.req);
    if (!businessObjId) {
      throw AppError.NotFound('Business context not available');
    }

    //debugging
console.debug('[BaseController @ _getWhatsAppConfig] STEP_1 Debugging whatsapp config', businessObjId)

    // Fetch active WhatsApp configuration
    const config = await waTools.getWhatsAppConfig(this.req, businessObjId);
    if (!config) {
      throw AppError.NotFound('Active WhatsApp configuration not found for this business');
    }

        //debugging
console.debug('[BaseController @ _getWhatsAppConfig] STEP_2 Debugging whatsapp config', config)

    // Construct all relevant Graph API endpoints
    const endpoints = {
      messagesUrl: `https://graph.facebook.com/${GRAPH_API_VERSION || '20.0'}/${config.phoneNumberId}/messages`,
      mediaUrl: `https://graph.facebook.com/${GRAPH_API_VERSION || '20.0'}/${config.phoneNumberId}/media`,
      profileUrl: `https://graph.facebook.com/${GRAPH_API_VERSION || '20.0'}/${config.phoneNumberId}/whatsapp_business_profile`,
      messageById: (messageId: string) =>
        `https://graph.facebook.com/${GRAPH_API_VERSION || '20.0'}/${messageId}`
    };

    const whatsAppConfig = { config, endpoints };

        //debugging
console.debug('[BaseController @ _getWhatsAppConfig] STEP_3 Debugging whatsapp config', whatsAppConfig)

    // Debugging output
    __debug({
      path: 'WhatsAppTest.controller',
      whatsappConfigData: whatsAppConfig
    });

    return whatsAppConfig;
  } catch (error: any) {
    // Preserve AppError, wrap others in InternalServerError
    if (error instanceof AppError) throw error;
    throw AppError.InternalServerError('Failed to retrieve WhatsApp configuration'); 
  }
}


} 

export default BaseController;