import { Request, Response, NextFunction } from 'express';
import mongoose, { 
  Types, 
  ClientSession, 
  Model, 
  HydratedDocument 
} from 'mongoose';
import { validators } from '@/utils/helpers/validators/validators.helper';
import BaseController from '@/controllers/base/Base.controller';
import { lg } from '@/config/others/debuggingConfig';
import { resetRolesInMemory } from '@/services/CASL/helpers/resetRoleInCacheMemory.helper';
import { 
  clearAbilityCacheForRoles, 
  clearRoleCache 
} from '@/services/CASL/caslCache.resolver';
import { 
  handleNullRequestBody, 
  validateAndSanitizeBoolean 
} from '@/utils/helpers/validations.helper';
import config from '@/config/appConfig';
import { toObjectId } from '@/utils/tools/idConverter';
import { AppError } from '@/utils/tools/appError';
import { userRoles } from '@/lib/userRoles';
import { ModelNames } from '@/models/dbModels';
import { ModelName } from '@/types/business/business.type';
import permissionHelpers from '@/services/CASL/custom/permissionProcessor.helpers';
import { IRole } from '@/models/RBAC/Role.schema';
import { UserRole } from '@/types/users/IUsers.type';
import { 
  actions, 
  subjects, 
  type Actions, 
  type Subjects 
} from '@/services/CASL/authCaslData';
import redisWrapper from '@/config/memory/redisConfig';

//constants
//actions
const READ = actions.READ;
const UPDATE = actions.UPDATE;
const CREATE = actions.CREATE;
const DELETE = actions.DELETE;

//subjects
const ROLE_SUBJECT = subjects.ROLE;

const logPath = {
  roleCreationErrors: config.logging.controllerErrors.roleCreationErrors,
  cacheError: config.logging.controllerErrors.catchBlockError,
};

const allowDebugging = lg.log_in_controller.role_and_permission;

//hydrate the Role interface
export type RoleDoc = HydratedDocument<IRole> & Record<string, unknown>;

/**
 * @class RoleController
 * @extends BaseController
 * @description Controller for managing user roles and their permissions within a school context.
 */
class RoleController extends BaseController {
  constructor() {
    super(ModelNames.ROLE);
  }

  /**
   * Retrieves the Role Mongoose model and the associated business ObjectId.
   *
   * - Calls the `_getModels` helper to retrieve the Role model dynamically.
   * - Ensures both the model and `businessObjId` are present.
   * - Throws contextual errors if retrieval fails.
   *
   * @private
   * @async
   * @returns {Promise<{ Role: Model<RoleDoc>, businessObjId: Types.ObjectId }>}
   * An object containing the Role model and the associated business ObjectId.
   *
   * @throws {AppError} When the Role model or business ID is missing,
   * or if model retrieval fails.
   *
   * @example
   * const { Role, businessObjId } = await this.getRoleModel();
   */
  private async _getRoleModel(): Promise<{
    Role: Model<RoleDoc>,
    businessObjId: Types.ObjectId
  }> {
    try {
      const {
        model: Role,
        businessObjId
      } = await this._getModel<RoleDoc>(ModelNames.ROLE as ModelName);

      if (!Role) {
        throw AppError.BadRequest(this._clientEnvBasedMsg(
          'Missing Role Model in Role Controller',
          'Something went wrong. Try again later.'
        ));
      }

      if (!businessObjId) {
        throw AppError.NotFound(this._clientEnvBasedMsg(
          'Missing businessObjId in Role Controller',
          'Something went wrong. Try again later.'
        ));
      }

      return { Role, businessObjId };

    } catch (error: any) {
      throw AppError.BadRequest(this._clientEnvBasedMsg(error, error.message));
    }
  }

  /**
   * @method createRole
   * @description Creates a new role with associated permissions
   * @route POST /api/v1/roles
   * @access Private (Admin only)
   * 
   * @param {Object} req.body - The request body containing role details
   * @param {string} req.body.name - Name of the role to create
   * @param {Array} req.body.permissions - Array of permissions to assign to the role
   * 
   * @returns {Object} Response object with created role data
   * @throws {AppError} 400 - If role name is invalid or already exists
   * @throws {AppError} 403 - If user lacks permission to create roles
   * @throws {AppError} 500 - If an unexpected error occurs
   */
  public createRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    this._setContext(req, res, next);
    this._setRequestContext(req);

    const session: ClientSession = await req.businessDb!.startSession();
    await session.startTransaction();

    try {
      
      const canCreate = await this._checkPermission(CREATE, ROLE_SUBJECT);
      if (!canCreate) {
        throw AppError.Forbidden(`Access denied: Lacking privileges to create ${ROLE_SUBJECT}`);
      }

      handleNullRequestBody({ reqBody: req.body, customMsg: 'No data provided for role creation' });
      const { name, permissions }: IRole = req.body;
      const { Role, businessObjId } = await this._getRoleModel();

      const validRoleName = this.formatRoleName(name) as UserRole;

      this.isSystemRoleOrThrow(validRoleName, this._clientEnvBasedMsg);

      await validators.checkDuplicateEntities<RoleDoc>(
        Role,
        { name: validRoleName },
        {
          session,
          customMessage: `Role "${name}" already exists.`,
          businessId: businessObjId
        }
      );

      const processedPermissions = await this._processPermissions(permissions);
      const [newRole] = await Role.create(
        [{
          name: validRoleName,
          permissions: processedPermissions,
          business: businessObjId,
          createdBy: req?.user?._id
        }],
        { session }
      );

      await this._clearRoleCaches(validRoleName as UserRole, req);
      await session.commitTransaction();
      
      this._sendResponse({
        res,
        statusCode: 200,
        message: 'Role created successfully',
        data: {
          role: newRole,
          permissions: processedPermissions
        }
      });

    } catch (error: any) {
      await this._handleRoleError(error, req, session, 'create');
      next(error);
    } finally {
      session?.endSession();
    }
  };

  /**
   * @method getAllRoles
   * @description Retrieves all roles for the current school
   * @route GET /api/v1/roles
   * @access Private (Admin only)
   * 
   * @returns {Object} Response object with array of roles
   * @throws {AppError} 403 - If user lacks permission to read roles
   * @throws {AppError} 500 - If an unexpected error occurs
   */
  public getAllRoles = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      
      const canRead = await this._checkPermission(READ, ROLE_SUBJECT);

      if (!canRead) {
        throw AppError.Forbidden(`Access denied: Lacking privileges to read ${ROLE_SUBJECT}`);
      }

      const { Role, businessObjId } = await this._getRoleModel();
      const roles = await Role.find({ business: businessObjId }).sort({ hierarchyLevel: -1 });

      res.status(200).json({
        status: 'success',
        results: roles.length,
        data: { roles }
      });
    } catch (error) {
      this._handleError(error, req, res, next);
    }
  };

  /**
   * @method getRole
   * @description Retrieves a single role by ID
   * @route GET /api/v1/roles/:roleID
   * @access Private (Admin only)
   * 
   * @param {string} req.params.roleID - The ID of the role to retrieve
   * 
   * @returns {Object} Response object with the requested role
   * @throws {AppError} 400 - If role ID is invalid
   * @throws {AppError} 403 - If user lacks permission to read roles
   * @throws {AppError} 404 - If role is not found
   * @throws {AppError} 500 - If an unexpected error occurs
   */
  public getRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      
      const canRead = await this._checkPermission(READ, ROLE_SUBJECT);

      if (!canRead) {
        throw AppError.Forbidden(`Access denied: Lacking privileges to read ${ROLE_SUBJECT}`);
      }

      const roleID = req.params.roleID;
      this._validateRoleId(roleID);

      const { Role, businessObjId } = await this._getRoleModel();
      const role = await Role.findOne({
        _id: toObjectId(roleID),
        business: businessObjId
      });

      if (!role) {
        throw AppError.NotFound(this._clientEnvBasedMsg(
            `Role not found with ID: ${roleID}`,
            'Requested resource not found'
          ));
      }

      res.status(200).json({ 
        status: 'success', 
        data: { role } 
      });
    } catch (error) {
      this._handleError(error, req, res, next);
    }
  };

  /**
   * @method updateRole
   * @description Updates an existing role and its permissions
   * @route PATCH /api/v1/roles/:roleID
   * @access Private (Admin only)
   * 
   * @param {string} req.params.roleID - The ID of the role to update
   * @param {Object} [req.body] - The fields to update
   * @param {string} [req.body.name] - New name for the role
   * @param {Array} [req.body.permissions] - New permissions for the role
   * 
   * @returns {Object} Response object with updated role data
   * @throws {AppError} 400 - If role ID is invalid or no valid fields provided
   * @throws {AppError} 403 - If user lacks permission to update roles
   * @throws {AppError} 404 - If role is not found
   * @throws {AppError} 500 - If an unexpected error occurs
   */
  public updateRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    this._setContext(req, res, next);
    this._setRequestContext(req);
    
    const session: ClientSession = await req.businessDb!.startSession();
    await session.startTransaction();

    try {
      
      const canUpdate = await this._checkPermission(UPDATE, ROLE_SUBJECT);
      if (!canUpdate) {
        throw AppError.Forbidden(`Access denied: Lacking privileges to update ${ROLE_SUBJECT}`);
      }

      const roleID = req.params.roleID;
      this._validateRoleId(roleID);

      handleNullRequestBody({ reqBody: req.body });
      const { name, permissions } = req.body;

      const { Role, businessObjId } = await this._getRoleModel();
      const existingRole = await Role.findOne({
        _id: toObjectId(roleID),
        business: businessObjId
      }).session(session);

      if (!existingRole) {
        throw AppError.NotFound(
            this._clientEnvBasedMsg(
            `Role not found with ID: ${roleID}`,
            'Requested resource not found'
          )
        );
      }

      const updateData: Partial<IRole> = {};
      if (name) {
        const validRoleName = this.formatRoleName(name) as UserRole;

        this.isSystemRoleOrThrow(validRoleName, this._clientEnvBasedMsg);

        await validators.checkDuplicateEntities<RoleDoc>(
          Role,
          { 
            name: validRoleName,
            _id: { $ne: existingRole._id }
          },
          {
            session,
            customMessage: `Role "${name}" already exists.`,
            businessId: businessObjId
          }
        );

        updateData.name = validRoleName as UserRole;
      }

      if (permissions) {
        updateData.permissions = await this._processPermissions(permissions);
      }

      if (Object.keys(updateData).length === 0) {
        throw AppError.BadRequest( 
          this._clientEnvBasedMsg(
            'No valid fields provided for update',
            'No changes detected. Please edit at least one field to update.'
          )
        );
      }

      const updatedRole = await Role.findOneAndUpdate(
        { _id: existingRole._id },
        updateData,
        { 
          new: true, 
          session,
          runValidators: true 
        }
      ).session(session);

      if (!updatedRole) {
        throw AppError.InternalServerError( 
          this._clientEnvBasedMsg(
            'Role update failed unexpectedly',
            'System error: Please try again'
          )
        );
      }

      await this._clearRoleCaches(existingRole.name, req);
      if (updateData.name) {
        await this._clearRoleCaches(updateData.name, req);
      }

      await session.commitTransaction();
      
      this._sendResponse({
        res,
        statusCode: 200,
        message: 'Role updated successfully',
        data: {
          role: updatedRole,
          changes: Object.keys(updateData)
        }
      });

    } catch (error: any) {
      await this._handleRoleError(error, req, session, 'update');
      next(error);
    } finally {
      session?.endSession();
    }
  };

  /**
   * @method deleteRole
   * @description Deletes a role from the system
   * @route DELETE /api/v1/roles/:roleID
   * @access Private (Admin only)
   * 
   * @param {string} req.params.roleID - The ID of the role to delete
   * 
   * @returns {Object} Response object with success message
   * @throws {AppError} 400 - If role ID is invalid
   * @throws {AppError} 403 - If user lacks permission to delete roles
   * @throws {AppError} 404 - If role is not found
   * @throws {AppError} 409 - If role is assigned to users
   * @throws {AppError} 500 - If an unexpected error occurs
   */
  public deleteRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    this._setContext(req, res, next);
    this._setRequestContext(req);
    
    const session: ClientSession = await req.businessDb!.startSession();
    await session.startTransaction();

    try {
      
      const canDelete = await this._checkPermission(DELETE, ROLE_SUBJECT);

      if (!canDelete) {
        throw AppError.Forbidden(`Access denied: Lacking privileges to delete ${ROLE_SUBJECT}`);
      }

      const roleID = req.params.roleID;
      this._validateRoleId(roleID);

      const { Role, businessObjId } = await this._getRoleModel();
      const role = await Role.findOne({
        _id: toObjectId(roleID),
        business: businessObjId
      }).session(session);

      if (!role) {
        throw AppError.NotFound( 
          this._clientEnvBasedMsg(
            `Role not found with ID: ${roleID}`,
            'Requested resource not found'
          )
        );
      }

      const { models: User } = await this._getUserModels(userRoles.USER);
      let totalUsersWithRole = 0;
      const userTypesWithRole: string[] = [];

      for (const [modelName, Model] of Object.entries(User)) {
        const count = await Model.countDocuments({
          roles: role._id,
          business: businessObjId
        }).session(session);

        if (count > 0) {
          totalUsersWithRole += count;
          userTypesWithRole.push(`${modelName}(${count})`);
        }
      }

      if (totalUsersWithRole > 0) {
        const technicalMessage = [
          `Cannot delete role "${role.name}" - it's assigned to ${totalUsersWithRole} user(s)`,
          `Affected user types: ${userTypesWithRole.join(', ')}`,
          `Role ID: ${role._id}`,
          `Role Name: ${role.name}`,
          `Total Users: ${totalUsersWithRole}`
        ].join(' | ');
      
        const userMessage = `This role cannot be deleted. It's currently assigned to ${totalUsersWithRole} user(s) across: ${userTypesWithRole.join(', ')}`;
      
        throw AppError.Conflict(
          this._clientEnvBasedMsg(technicalMessage, userMessage)
        );
      }

      await Role.deleteOne({ _id: role._id }).session(session);
      await this._clearRoleCaches(role.name, req);

      await session.commitTransaction();
      
      this._sendResponse({
        res,
        statusCode: 200,
        data: null,
        message: this._clientEnvBasedMsg(
          `Role "${role.name}" deleted successfully`,
          'Role deleted successfully'
        )
      });

    } catch (error: any) {
      await this._handleRoleError(error, req, session, 'delete');
      next(error);
    } finally {
      session?.endSession();
    }
  };

  /**
 * @method resetRoleInMemory
 * @description Resets all role-related caches with optional Redis flush
 * @route POST /api/v1/roles/reset-cache
 * @access Private (Admin only)
 * 
 * @param {Object} [req.body] - Optional parameters
 * @param {boolean} [req.body.dangerousClear] - If true, flushes entire Redis cache
 * 
 * @returns {Object} Response object with cache reset results
 * @throws {AppError} 422 - If cache reset fails
 * @throws {AppError} 500 - If an unexpected error occurs
 */
public resetRoleInMemory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    this._setContext(req, res, next);
    this._setRequestContext(req);
    

    const { dangerousClear } = req.body;
    const result = await resetRolesInMemory(req);

    if (!result.success) {
      throw AppError.UnprocessableEntity(result.error || 'Role reset failed');
    }

    let redisCleared = false;
    if (dangerousClear) {
      const isDangerousClear = validateAndSanitizeBoolean(dangerousClear);
      if (isDangerousClear) {
        try {
          // Use the new Redis wrapper's executeCommand method
          const flushResult = await redisWrapper.executeCommand<string>('flushAll');
          redisCleared = flushResult === 'OK';
          
          if (redisCleared) {
            await this._logToFile({
              message: 'Redis cache flushed successfully',
              schoolId: result.businessId,
              timestamp: new Date().toISOString()
            }, 'cacheReset.log');
          }
        } catch (redisError) {
          const errorMessage = redisError instanceof Error ? redisError.message : 'Unknown Redis error';
          
          await this._logToFile({
            message: 'Redis flushAll failed',
            error: errorMessage,
            schoolId: result.businessId,
            timestamp: new Date().toISOString()
          }, 'cacheErrors.log');

          if (allowDebugging) this._debug({
            name: '[Role.controller] Redis flushAll failed',
            error: errorMessage,
          });
        }
      }
    }

    this._sendResponse({
      res,
      statusCode: 200,
      message: 'All role caches reset successfully',
      data: {
        memoryCacheCleared: result.cleared,
        schoolId: result.businessId,
        timestamp: new Date().toISOString(),
        redisCleared,
        redisStatus: await redisWrapper.healthCheck()
      }
    });

  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }

    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    await this._logToFile({
      message: '[Role.controller] Critical error in resetRoleInMemory',
      error: errorMessage,
      timestamp: new Date().toISOString()
    }, 'cacheErrors.log');
    
    this._debug({
      name: '[Role.controller] Critical error in resetRoleInMemory',
      error: errorMessage,
    });

    return next(AppError.InternalServerError('A system error occurred during cache reset'));
  }
};

  // Private helper methods
  private async _checkPermission(
    action: Actions, 
    subject: Subjects,
    subjectInstance = null,
    context = null
  ): Promise<boolean> {
    try {
      return await this._can(action, subject);
    } catch (abilityError: any) {
      throw AppError.Forbidden(
        this._clientEnvBasedMsg(
          abilityError.message || `Access denied: Cannot ${action} ${subject}`,
          `Access denied: Cannot ${action} ${subject}`
        )
      );
    }
  }

  private _validateRoleId(roleID: string | Types.ObjectId): void {
    if (!roleID) {
      throw AppError.BadRequest(
        this._clientEnvBasedMsg(
          'Missing role ID from request parameters',
          'Resource identifier not provided'
        )
      );
    }

    if (!mongoose.Types.ObjectId.isValid(roleID)) {
      throw AppError.BadRequest( 
        this._clientEnvBasedMsg(
          `Invalid role ID format: ${roleID}`,
          'Invalid resource identifier format'
        )
      );
    }
  }

  private async _processPermissions(permissions: any[]): Promise<any[]> {
    try {
      const processedPermissions = await permissionHelpers.validateAndProcessPermissions(permissions, {
        allowTemplates: true
      });

      if (!processedPermissions || processedPermissions.length === 0) {
        throw AppError.BadRequest(this._clientEnvBasedMsg(
          'Processed permissions cannot be empty',
          'Something went wrong. Try again later.' 
        ));
      }

      return processedPermissions;
    } catch (validationError: any) {
      const errorMessage = this._clientEnvBasedMsg(
        `Permission validation failed: ${validationError.message}`,
        'Invalid permission configuration'
      );
      throw AppError.BadRequest(errorMessage);
    }
  }

  private async _clearRoleCaches(roleName: UserRole, req: Request): Promise<void> {
    try {
      await clearRoleCache(req, [roleName]);
      await clearAbilityCacheForRoles({
        roleNames: [roleName],
        req,
      });
      await permissionHelpers.clearPermissionCaches();
    } catch (cacheError: any) {
      await this._logToFile({
        message: 'Cache clearance failed',
        error: cacheError.message,
        roleName
      }, logPath.roleCreationErrors);
    }
  }

  /**
   * Handles role-related errors during transactional operations (create, update, delete).
   * 
   * - Aborts the active MongoDB session.
   * - Logs detailed contextual error information (user, operation, roleId, etc.) if the error is an instance of `AppError`.
   * - Delegates to the standard error handler if request context is available.
   * - Throws a `BadRequest` error if the controller context has not been initialized.
   * 
   * @private
   * @async
   * @method _handleRoleError
   * 
   * @param {Error | AppError} error - The caught error during the operation.
   * @param {Request} req - The Express request object.
   * @param {ClientSession} session - The active MongoDB session to abort.
   * @param {'create' | 'update' | 'delete'} operation - The operation being performed when the error occurred.
   * 
   * @returns {Promise<void>}
   * 
   * @throws {AppError} If controller context (`req`, `res`, `next`) is not initialized.
   * 
   * @example
   * try {
   *   await this._performRoleUpdate();
   * } catch (error) {
   *   await this._handleRoleError(error, req, session, 'update');
   * }
   */
  private async _handleRoleError(
    error: Error | AppError,
    req: Request,
    session: ClientSession,
    operation: 'create' | 'update' | 'delete'
  ): Promise<void> {
    await session.abortTransaction();
    
    if (error instanceof AppError) {
      await this._logToFile({
        message: `Role ${operation} failed`,
        error: error.message,
        statusCode: error.statusCode,
        ...(operation !== 'create' && { roleId: req.params.roleID }),
        user: req.user?._id,
        ...(operation === 'update' && { updateData: req.body })
      }, logPath.roleCreationErrors);
    }

    if (this.req && this.res && this.next) {
      this._handleError(error, this.req, this.res, this.next);
    } else {
      throw AppError.BadRequest("Request context not initialized in controller");
    }
  }

/**
 * Formats a role name by replacing spaces with underscores and converting to lowercase.
 * If there are no spaces, returns the trimmed name in lowercase.
 *
 * @param {string} name - The role name to format.
 * @returns {string} The formatted role name in lowercase.
 */
protected formatRoleName(name: UserRole) {
  const trimmed = name.trim().toLowerCase();
  return trimmed.includes(' ')
    ? trimmed.replace(/\s+/g, '_')
    : trimmed;
}


}

export default new RoleController();