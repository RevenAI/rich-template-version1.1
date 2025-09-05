import { Request, Response, NextFunction } from 'express';
import mongoose, { Model, Types } from 'mongoose';
import { ModelNames } from '@/models/dbModels';
import { ModelName } from '@/types/business/business.type';
import BaseController from '@/controllers/base/Base.controller';
import { AppError } from '@/utils/tools/appError';
import { IUserPermission } from '@/models/RBAC/UserPermission.schema';
import { HydratedDocument } from 'mongoose';
import { toObjectId } from '@/utils/tools/idConverter';

// Hydrate the UserPermission interface
export type UserPermissionDoc = HydratedDocument<IUserPermission> & Record<string, unknown>;

type ValidationOptions = {
  checkReqBody?: boolean;
  hasIdInReqBody?: boolean;
  hasIdInParams?: boolean;
  wantPermValidation?: boolean;
};

/**
 * @class UserPermissionController
 * @extends BaseController
 * @description Controller for managing granular user permissions within a business context.
 * Provides endpoints for granting, retrieving, updating, and revoking user permissions.
 */
class UserPermissionController extends BaseController {
  constructor() {
    super(ModelNames.USER_PERMISSION);
  }

  /**
   * Retrieves the UserPermission model and business ObjectId
   * @private
   * @returns {Promise<{UserPermission: Model<UserPermissionDoc>, businessObjId: Types.ObjectId}>}
   * @throws {AppError} If model or business ID is missing
   */
  private async _getPermModel(): Promise<{
    UserPermission: Model<UserPermissionDoc>;
    businessObjId: Types.ObjectId;
  }> {
    try {
      const {
        model: UserPermission,
        businessObjId
      } = await this._getModel<UserPermissionDoc>(ModelNames.USER_PERMISSION as ModelName);

      if (!UserPermission) {
        throw AppError.BadRequest(this._clientEnvBasedMsg(
          'Missing UserPermission Model in Permission Controller',
          'Something went wrong. Try again later.'
        ));
      }

      if (!businessObjId) {
        throw AppError.NotFound(this._clientEnvBasedMsg(
          'Missing businessObjId in Permission Controller',
          'Something went wrong. Try again later.'
        ));
      }

      return { UserPermission, businessObjId };

    } catch (error: any) {
      throw AppError.BadRequest(this._clientEnvBasedMsg(error, error.message));
    }
  }

  /**
   * Validates required fields in the request
   * @private
   * @param {Request} req - Express request object
   * @param {ValidationOptions} options - Validation configuration options
   * @throws {AppError} If validation fails
   */
  private _validateRequiredFields(req: Request, options: ValidationOptions = {}): void {
    const {
      checkReqBody = true,
      hasIdInReqBody = false,
      hasIdInParams = false,
      wantPermValidation = false
    } = options;

    if (checkReqBody) {
      if (!req.body || Object.keys(req.body).length === 0) {
        throw AppError.BadRequest('No changes detected. Request body cannot be empty.');
      }
    }

    if (hasIdInReqBody) {
      const { userId } = req.body;
      if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
        throw AppError.BadRequest('Valid user ID is required in request body');
      }
    }

    if (hasIdInParams) {
      const { userId } = req.params;
      if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
        throw AppError.BadRequest('Valid user ID is required in URL parameters');
      }
    }

    if (wantPermValidation) {
      const { permissions } = req.body;
      if (!permissions || !Array.isArray(permissions) || permissions.length === 0) {
        throw AppError.BadRequest('Valid permissions array is required');
      }
    }
  }

  /**
   * Clears the user's permission cache after an update
   * @private
   * @param {Request} req - Express request with abilityService
   * @param {string} userId - ID of user whose cache to clear
   */
  private async _clearUserCacheAfterPermModification(
    req: Request,
    userId: string
  ): Promise<void> {
    try {
      req.abilityService?._clearUserCache(userId);
    } catch (error: any) {
    throw AppError.InternalServerError(
      this._clientEnvBasedMsg(
        error, 
        'Failed to clear user cache'
      ))
    }
  }
  /**
   * @method grantPermissions
   * @description Grants or updates permissions for a specific user
   * @route POST /api/v1/user-permissions
   * @access Private (Admin only)
   * 
   * @param {Object} req.body - Request body containing permissions data
   * @param {string} req.body.userId - ID of the user to grant permissions to
   * @param {Array} req.body.permissions - Array of permissions to grant
   * 
   * @returns {Object} Response with the updated permission document
   * @throws {AppError} 400 - If input validation fails
   * @throws {AppError} 404 - If user not found
   * @throws {AppError} 500 - If server error occurs
   */
  public async grantPermissions(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    this._setContext(req, res, next);
    this._setRequestContext(req);

    try {
      this._validateRequiredFields(req, { hasIdInReqBody: true, wantPermValidation: true });
      const { userId, permissions } = req.body;

      const { UserPermission, businessObjId } = await this._getPermModel();
      
      const userPerm = await UserPermission.findOneAndUpdate(
        { 
          user: toObjectId(userId),
          business: businessObjId 
        },
        {
          permissions,
          business: businessObjId,
          grantedBy: req.user?._id,
          grantedByModel: req.user?.modelName || 
          (req.user?.constructor as any)?.modelName || 
          ModelNames.USER
        },
        { new: true, upsert: true, runValidators: true }
      );

      await this._clearUserCacheAfterPermModification(req, userId);

      this._sendResponse({
        res,
        statusCode: 200,
        data: { permission: userPerm },
        message: 'Permissions granted successfully'
      });
    } catch (error) {
      this._handleError(error, req, res, next);
    }
  }

  /**
   * @method getUserPermissions
   * @description Retrieves permissions for a specific user
   * @route GET /api/v1/user-permissions/:userId
   * @access Private (Admin only)
   * 
   * @param {string} req.params.userId - ID of the user to retrieve permissions for
   * 
   * @returns {Object} Response with the user's permission document
   * @throws {AppError} 400 - If user ID is invalid
   * @throws {AppError} 404 - If permissions not found
   * @throws {AppError} 500 - If server error occurs
   */
  public async getUserPermissions(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    this._setContext(req, res, next);
    this._setRequestContext(req);

    try {
      this._validateRequiredFields(req, { hasIdInParams: true, checkReqBody: false });
      const { userId } = req.params;
    
      const { UserPermission, businessObjId } = await this._getPermModel();
      const permission = await UserPermission.findOne({
        user: toObjectId(userId),
        business: businessObjId
      });

      if (!permission) {
        throw AppError.NotFound('Permissions not found for this user');
      }

      this._sendResponse({
        res, 
        statusCode: 200, 
        data: { permission },
        message: 'User permissions retrieved successfully'
      });
    } catch (error) {
      this._handleError(error, req, res, next);
    }
  }

  /**
   * @method updatePermissions
   * @description Updates existing permissions for a user
   * @route PATCH /api/v1/user-permissions/:userId
   * @access Private (Admin only)
   * 
   * @param {string} req.params.userId - ID of the user to update
   * @param {Object} req.body - Request body containing new permissions
   * @param {Array} req.body.permissions - Updated permissions array
   * 
   * @returns {Object} Response with the updated permission document
   * @throws {AppError} 400 - If input validation fails
   * @throws {AppError} 404 - If permissions not found
   * @throws {AppError} 500 - If server error occurs
   */
  public async updatePermissions(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    this._setContext(req, res, next);
    this._setRequestContext(req);

    try {
      this._validateRequiredFields(req, { hasIdInParams: true, wantPermValidation: true });
      const { userId } = req.params;
      const { permissions } = req.body;

      const { UserPermission, businessObjId } = await this._getPermModel();
      
      const updatedPerm = await UserPermission.findOneAndUpdate(
        { 
          user: toObjectId(userId),
          business: businessObjId
        },
        { permissions },
        { new: true, runValidators: true }
      );

      if (!updatedPerm) {
        throw AppError.NotFound('Permissions not found for this user');
      }

      await this._clearUserCacheAfterPermModification(req, userId);

      this._sendResponse({
        res, 
        statusCode: 200, 
        data: { permission: updatedPerm },
        message: 'Permissions updated successfully'
      });
    } catch (error) {
      this._handleError(error, req, res, next);
    }
  }

  /**
   * @method revokePermissions
   * @description Revokes all permissions for a user
   * @route DELETE /api/v1/user-permissions/:userId
   * @access Private (Admin only)
   * 
   * @param {string} req.params.userId - ID of the user to revoke permissions from
   * 
   * @returns {Object} Response with success message
   * @throws {AppError} 400 - If user ID is invalid
   * @throws {AppError} 404 - If permissions not found
   * @throws {AppError} 500 - If server error occurs
   */
  public async revokePermissions(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    this._setContext(req, res, next);
    this._setRequestContext(req);

    try {
      this._validateRequiredFields(req, { hasIdInParams: true, checkReqBody: false });
      const { userId } = req.params;

      const { UserPermission, businessObjId } = await this._getPermModel();
      
      const deleted = await UserPermission.findOneAndDelete({
        user: toObjectId(userId),
        business: businessObjId
      });

      if (!deleted) {
        throw AppError.NotFound('Permissions not found for this user');
      }

      await this._clearUserCacheAfterPermModification(req, userId);

      this._sendResponse({
        res, 
        statusCode: 200, 
        data: null,
        message: 'Permissions revoked successfully'
      });
    } catch (error) {
      this._handleError(error, req, res, next);
    }
  }
}

export default new UserPermissionController();