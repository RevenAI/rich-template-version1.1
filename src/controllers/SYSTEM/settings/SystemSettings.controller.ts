import { Request, Response, NextFunction } from 'express';
import AsyncHandler from "express-async-handler";
import { AppError } from "@/utils/tools/appError";
import { ModelNames } from "@/models/dbModels";
import { formatString, handleNullRequestBody } from '@/utils/helpers/validations.helper';
import BaseController from '@/controllers/base/Base.controller';

/**
 * Controller for handling system settings operations
 * @class SystemSettingsController
 * @extends BaseController
 * @description Provides methods for CRUD operations on system settings with tenant isolation
 */
class SystemSettingsController extends BaseController {
    /**
     * Creates an instance of SystemSettingsController
     * @constructor
     */
    constructor() {
        super(ModelNames.BUSINESS);
    }

    /**
     * Validates if the request body is not null or undefined
     * @private
     * @param {Request} reqBody - Express request object
     * @throws {AppError} Throws BadRequest error if request body is empty
     * @returns {void}
     */
    private checkNullRequestBody(reqBody: Request): void {
        handleNullRequestBody({
            reqBody,
            customMsg: 'No data provided for system settings configuration',
        });
    }

    /**
     * Creates new system settings for a tenant
     * @route   POST /api/v1/system-settings
     * @async
     * @public
     * @param {Request} req - Express request object
     * @param {Response} res - Express response object
     * @param {NextFunction} next - Express next function
     * @throws {AppError} Throws Conflict error if settings already exist for tenant
     * @returns {Promise<void>}
     */
    public createSettings = AsyncHandler(
        async (req: Request, res: Response, next: NextFunction): Promise<void> => {
            this._setContext(req, res, next);
            //this._setRequestContext(req);
            this.checkNullRequestBody(req.body);
            const { model: Settings, businessObjId } = await this._getBusinessSettings();
            const settingsName = formatString(req.businessContext?.id as string, 1); // Convert to uppercase

            //Check for existing settings for this tenant
            const existingSettings = await Settings.findOne({
                settingsName,
                tenantId: businessObjId
            });

            if (existingSettings) {
                throw AppError.Conflict(`System settings already exist for this tenant`);
            }

            const data = {
                settingsName,
                tenantId: businessObjId,
                ...req.body
            }

            const newSettings = await Settings.create(data);

            this._sendResponse({
                res,
                statusCode: 201,
                data: newSettings
            });
        }
    );

    /**
     * Updates system settings for a tenant
     * @route   PATCH /api/v1/system-settings/:id
     * @async
     * @public
     * @param {Request} req - Express request object
     * @param {Response} res - Express response object
     * @param {NextFunction} next - Express next function
     * @throws {AppError} Throws NotFound error if settings don't exist
     * @returns {Promise<void>}
     */
    public updateSettings = AsyncHandler(
        async (req: Request, res: Response, next: NextFunction): Promise<void> => {
            this._setContext(req, res, next);
            //this._setRequestContext(req);
            const { model: Settings, businessObjId } = await this._getBusinessSettings(false);

            const { id } = req.params;
            this._isValidObjectId(id);
            this.checkNullRequestBody(req.body);

            // Explicitly get settings for the current tenant business (tenant isolation)
            const settings = await Settings.findOne({ _id: id, tenantId: businessObjId });
            if (!settings) {
                return next(AppError.NotFound('System settings not found'));
            }

            const updates = { ...req.body, tenantId: undefined } // Prevent tenantId from being changed

            const updatedSettings = await Settings.findByIdAndUpdate(
                id,
                updates,
                { new: true, runValidators: true }
            );

            this._sendResponse({
                res,
                statusCode: 200,
                data: updatedSettings
            });
        }
    );

    /**
     * Gets all system settings (admin only)
     * @route   GET /api/v1/system-settings/
     * @async
     * @public
     * @param {Request} req - Express request object
     * @param {Response} res - Express response object
     * @returns {Promise<void>}
     */
    public getAllSettings = AsyncHandler(
        async (req: Request, res: Response, next: NextFunction): Promise<void> => {
            this._setContext(req, res, next);
            //this._setRequestContext(req);
            const { model: Settings } = await this._getBusinessSettings(false);
            const settings = await Settings.find().sort({ createdAt: -1 });

            this._sendResponse({
                res,
                statusCode: 200,
                data: { count: settings.length, settings }
            });
        }
    );

    /**
     * Gets system settings by ID
     * @route   GET /api/v1/system-settings/:id
     * @async
     * @public
     * @param {Request} req - Express request object
     * @param {Response} res - Express response object
     * @param {NextFunction} next - Express next function
     * @throws {AppError} Throws NotFound error if settings don't exist
     * @returns {Promise<void>}
     */
    public getSettingsById = AsyncHandler(
        async (req: Request, res: Response, next: NextFunction): Promise<void> => {
            this._setContext(req, res, next);
            //this._setRequestContext(req);
            const { model: Settings, businessObjId } = await this._getBusinessSettings(false);

            const { id } = req.params;
            this._isValidObjectId(id);
            // Explicitly get settings for the current tenant business
            const settings = await Settings.findOne({ _id: id, tenantId: businessObjId });
            if (!settings) {
                return next(AppError.NotFound('System settings not found'));
            }

            this._sendResponse({
                res,
                statusCode: 200,
                data: settings
            });
        }
    );

    /**
 * Deletes system settings
 * @route   DELETE /api/v1/system-settings/:id
 * @async
 * @public
 * @param {Request} req - Express request object
 * @param {Response} res - Express response object
 * @param {NextFunction} next - Express next function
 * @throws {AppError} Throws NotFound error if settings don't exist
 * @returns {Promise<void>}
 */
public deleteSettings = AsyncHandler(
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      this._setContext(req, res, next);
      //this._setRequestContext(req);
      const { model: Settings, businessObjId } = await this._getBusinessSettings(false);

      const { id } = req.params;
      this._isValidObjectId(id);

      // First verify the document exists and belongs to this tenant
      const settingsToDelete = await Settings.findOne({ 
          _id: id, 
          tenantId: businessObjId 
      }).select('_id').lean();

      if (!settingsToDelete) {
          return next(AppError.NotFound('System settings not found for this tenant'));
      }

      // Perform the actual deletion
      const deletionResult = await Settings.deleteOne({ 
          _id: settingsToDelete._id, 
          tenantId: businessObjId 
      });

      if (deletionResult.deletedCount === 0) {
          return next(AppError.NotFound('System settings not found or already deleted'));
      }

      this._sendResponse({
          res,
          statusCode: 200,
          data: deletionResult,
          message: 'System settings deleted successfully'
      });
  }
);


}

export default new SystemSettingsController();