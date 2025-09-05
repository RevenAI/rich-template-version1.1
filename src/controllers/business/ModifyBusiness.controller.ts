import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import BaseController from "@/controllers/base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import { validateWithJoi } from "@/utils/helpers/validateWithJoi.helper";
import { NextFunction, Request, Response } from "express";
import AsyncHandler from "express-async-handler";
import { AppError } from "@/utils/tools/appError";
import { businessUpdateSchema } from "@/models/validators/business/business.validator";
import mongoose from "mongoose";
import { dbManager } from "@/config/db/dbConnectManager";
import { IBusiness } from "@/models/SYSTEM-DB/Business.model";
import { handleNullRequestBody } from "@/utils/helpers/validations.helper";
import { getClientInfo } from "@/utils/tools/getClientInfo";
import initialConnectSchema from "@/models/InitialConnect.schema";
import { validators } from "@/utils/helpers/validators/validators.helper";

/**
 * @class ModifyBusiness
 * @extends BaseController
 * @description Controller for handling business modification operations (update and delete)
 */
class ModifyBusiness extends BaseController {
  constructor() {
    super(ModelNames.BUSINESS);
  }

  /**
   * Checks for missing required models and throws an error if any are missing
   * @private
   * @param {any[]} models - Array of models to check
   * @throws {AppError} Throws NotFound error if any models are missing
   */
  private _checkMissingModels(models: any[]): void {
    const missing = models.filter(model => !model);
    if (missing.length > 0) {
      const msg = missing.length === 1
        ? `Required model (${ModelNames[missing[0] as keyof typeof ModelNames]}) not found.`
        : `Missing required models: ${missing.map(m => ModelNames[m as keyof typeof ModelNames]).join(', ')}`;
      
      throw AppError.NotFound(this._clientEnvBasedMsg(
        msg,
        "Required model(s) not found."
      ));
    }
  }

  /**
   * Rolls back database operations in case of failure
   * @private
   * @async
   * @param {mongoose.ClientSession | null} systemSession - System database session
   * @param {mongoose.ClientSession | null} businessSession - Business database session
   */
  private async _rollbackOperations(
    systemSession: mongoose.ClientSession | null,
    businessSession: mongoose.ClientSession | null
  ): Promise<void> {
    try {
      if (businessSession && businessSession.inTransaction()) {
        await businessSession.abortTransaction();
        await businessSession.endSession();
      }
      
      if (systemSession && systemSession.inTransaction()) {
        await systemSession.abortTransaction();
        await systemSession.endSession();
      }
    } catch (rollbackError) {
      console.error('Rollback failed:', rollbackError);
    }
  }

  /**
   * Adapts Express request object for client info extraction
   * @private
   * @param {Request} req - Express request object
   * @returns {Object} Adapted request object
   */
  private _adaptExpressRequest(req: Request): {
    headers: Record<string, string | undefined>;
    connection?: any;
    socket?: any;
  } {
    return {
      headers: Object.fromEntries(
        Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
      ),
      connection: req.connection,
      socket: req.socket
    };
  }

  /**
   * @desc    Update business information
   * @route   PATCH /api/v1/business/:id
   * @access  Private (Business Owner/Admin)
   * @param {string} id - Business ID to update
   * @returns {Object} Updated business information
   */
  public updateBusiness = AsyncHandler(
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      this._setContext(req, res, next);
      let systemSession: mongoose.ClientSession | null = null;
      let businessSession: mongoose.ClientSession | null = null;
      let businessConnection: mongoose.Connection | null = null;

      try {
        // Get client information for audit logging
        const clientInformation = await getClientInfo(this._adaptExpressRequest(req));

        // Validate request body
        handleNullRequestBody({
          reqBody: req.body,
          customMsg: 'No data provided for update',
        });
        
        const validated = await validateWithJoi({
          schema: businessUpdateSchema,
          data: req.body,
        });

        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
          throw AppError.BadRequest('Invalid business ID');
        }

        // Start system database session
        systemSession = await mongoose.startSession();
        await systemSession.startTransaction();

        const { Business, ClientInfo } = getSystemModels([
          ModelNames.BUSINESS,
          ModelNames.CLIENT_INFO,
        ]);

        this._checkMissingModels([Business, ClientInfo]);

        // Check if business exists
        const existingBusiness = await Business.findById(id).session(systemSession) as IBusiness;
        if (!existingBusiness) {
          throw AppError.NotFound('Business not found');
        }

        // Prevent updating slug as it's used for database connection
        if (validated.slug && validated.slug !== existingBusiness.slug) {
          throw AppError.BadRequest('Business slug cannot be modified');
        }

        const cleanedPhone = validators.validatePhoneNumber(validated.phone);
        // Update business fields
        const updates: Partial<IBusiness> = {
          name: validated.name || existingBusiness.name,
          email: validated.email || existingBusiness.email,
          phone: cleanedPhone || existingBusiness.phone,
          website: validated.website || existingBusiness.website,
          isActive: validated.isActive !== undefined ? validated.isActive : existingBusiness.isActive,
          isApproved: validated.isApproved !== undefined ? validated.isApproved : existingBusiness.isApproved,
        };

        // Apply updates
        Object.assign(existingBusiness, updates);
        const updatedBusiness = await existingBusiness.save({ session: systemSession });

        // Register client information for audit
        const [registeredClientInfo] = await ClientInfo.create([clientInformation], { session: systemSession });

        if (!registeredClientInfo) {
          await this._rollbackOperations(systemSession, businessSession);
          throw AppError.UnprocessableEntity('Update failed - client verification issue');
        }

        // Commit system database transaction
        await systemSession.commitTransaction();

        // PHASE 2: Update business-specific database if needed
        // (Add any business-specific updates here if needed)
        businessConnection = await dbManager.getBusinessDbConnection(updatedBusiness.slug);
        businessSession = await businessConnection.startSession();
        await businessSession.startTransaction();

        // Example: Update business name in tenant database if needed
        // const SomeModel = businessConnection.model(...);
        // await SomeModel.updateOne(...);

        await businessSession.commitTransaction();

        this._sendResponse({
          res,
          statusCode: 200,
          message: `${updatedBusiness.name || 'Business'} updated successfully`,
          data: {
            updatedBusiness: updatedBusiness.toJSON(),
            clientInfo: registeredClientInfo
          },
        });

      } catch (error: any) {
        await this._rollbackOperations(systemSession, businessSession);
        this._catchBlockErrors(error);
      } finally {
        if (systemSession) await systemSession.endSession();
        if (businessSession) await businessSession.endSession();
        if (businessConnection) await businessConnection.close();
      }
    }
  );

  /**
   * @desc    Delete a business (soft delete)
   * @route   DELETE /api/v1/business/:id
   * @access  Private (System Admin only)
   * @param {string} id - Business ID to delete
   * @returns {Object} Confirmation of deletion
   */
  public softDeleteBusiness = AsyncHandler(
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      this._setContext(req, res, next);
      let systemSession: mongoose.ClientSession | null = null;
      let businessSession: mongoose.ClientSession | null = null;
      let businessConnection: mongoose.Connection | null = null;

      try {
        // Get client information for audit logging
        const clientInformation = await getClientInfo(this._adaptExpressRequest(req));

        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
          throw AppError.BadRequest('Invalid business ID');
        }

        // Start system database session
        systemSession = await mongoose.startSession();
        await systemSession.startTransaction();

        const { Business, ClientInfo } = getSystemModels([
          ModelNames.BUSINESS,
          ModelNames.CLIENT_INFO,
        ]);

        this._checkMissingModels([Business, ClientInfo]);

        // Check if business exists
        const existingBusiness = await Business.findById(id).session(systemSession) as IBusiness;
        if (!existingBusiness) {
          throw AppError.NotFound('Business not found');
        }

        // Soft delete (mark as inactive)
        existingBusiness.isActive = false;
        existingBusiness.deletedAt = new Date();
        const deletedBusiness = await existingBusiness.save({ session: systemSession });

        // Register client information for audit
        const [registeredClientInfo] = await ClientInfo.create([clientInformation], { session: systemSession });

        if (!registeredClientInfo) {
          await this._rollbackOperations(systemSession, businessSession);
          throw AppError.UnprocessableEntity('Deletion failed - client verification issue');
        }

        // Commit system database transaction
        await systemSession.commitTransaction();

        // PHASE 2: Handle business-specific database cleanup
        businessConnection = await dbManager.getBusinessDbConnection(deletedBusiness.slug);
        businessSession = await businessConnection.startSession();
        await businessSession.startTransaction();

        // Example: Mark all tenant data as inactive
        // const SomeModel = businessConnection.model(...);
        // await SomeModel.updateMany({}, { isActive: false });

        await businessSession.commitTransaction();

        this._sendResponse({
          res,
          statusCode: 200,
          message: `${deletedBusiness.name || 'Business'} has been deactivated successfully`,
          data: {
            deletedBusiness: deletedBusiness.toJSON(),
            clientInfo: registeredClientInfo
          },
        });

      } catch (error: any) {
        await this._rollbackOperations(systemSession, businessSession);
        this._catchBlockErrors(error);
      } finally {
        if (systemSession) await systemSession.endSession();
        if (businessSession) await businessSession.endSession();
        if (businessConnection) await businessConnection.close();
      }
    }
  );

    /**
   * @desc    Restore a soft-deleted business
   * @route   PATCH /api/v1/business/:id/restore
   * @access  Private (System Admin only)
   * @param {string} id - Business ID to restore
   * @returns {Object} Restored business information
   */
    public restoreBusiness = AsyncHandler(
      async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        this._setContext(req, res, next);
        let systemSession: mongoose.ClientSession | null = null;
        let businessSession: mongoose.ClientSession | null = null;
        let businessConnection: mongoose.Connection | null = null;
  
        try {
          // Get client information for audit logging
          const clientInformation = await getClientInfo(this._adaptExpressRequest(req));
  
          const { id } = req.params;
          if (!mongoose.Types.ObjectId.isValid(id)) {
            throw AppError.BadRequest('Invalid business ID');
          }
  
          // Start system database session
          systemSession = await mongoose.startSession();
          await systemSession.startTransaction();
  
          const { Business, ClientInfo } = getSystemModels([
            ModelNames.BUSINESS,
            ModelNames.CLIENT_INFO,
          ]);
  
          this._checkMissingModels([Business, ClientInfo]);
  
          // Find the soft-deleted business
          const deletedBusiness = await Business.findOne({
            _id: id,
            isActive: false
          }).session(systemSession) as IBusiness;
  
          if (!deletedBusiness) {
            throw AppError.NotFound('No inactive business found with this ID');
          }
  
          // Restore the business
          deletedBusiness.isActive = true;
          deletedBusiness.deletedAt = null;
          const restoredBusiness = await deletedBusiness.save({ session: systemSession });
  
          // Register client information for audit
          const [registeredClientInfo] = await ClientInfo.create([clientInformation], { session: systemSession });
  
          if (!registeredClientInfo) {
            await this._rollbackOperations(systemSession, businessSession);
            throw AppError.UnprocessableEntity('Restoration failed - client verification issue');
          }
  
          // Commit system database transaction
          await systemSession.commitTransaction();
  
          // PHASE 2: Restore business-specific data if needed
          businessConnection = await dbManager.getBusinessDbConnection(restoredBusiness.slug);
          businessSession = await businessConnection.startSession();
          await businessSession.startTransaction();
  
          // Example: Restore all tenant data if needed
          // const SomeModel = businessConnection.model(...);
          // await SomeModel.updateMany({}, { isActive: true });
  
          await businessSession.commitTransaction();
  
          this._sendResponse({
            res,
            statusCode: 200,
            message: `${restoredBusiness.name || 'Business'} has been restored successfully`,
            data: {
              restoredBusiness: restoredBusiness.toJSON(),
              clientInfo: registeredClientInfo
            },
          });
  
        } catch (error: any) {
          await this._rollbackOperations(systemSession, businessSession);
          this._catchBlockErrors(error);
        } finally {
          if (systemSession) await systemSession.endSession();
          if (businessSession) await businessSession.endSession();
          if (businessConnection) await businessConnection.close();
        }
      }
    );
  
    /**
     * @desc    Permanently delete a business and all its references
     * @route   DELETE /api/v1/business/:id/permanent
     * @access  Private (System Admin only)
     * @param {string} id - Business ID to permanently delete
     * @returns {Object} Confirmation of permanent deletion
     */
    public permanentDeleteBusiness = AsyncHandler(
      async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        this._setContext(req, res, next);
        let systemSession: mongoose.ClientSession | null = null;
        let businessSession: mongoose.ClientSession | null = null;
        let businessConnection: mongoose.Connection | null = null;
  
        try {
          // Get client information for audit logging
          const clientInformation = await getClientInfo(this._adaptExpressRequest(req));
  
          const { id } = req.params;
          if (!mongoose.Types.ObjectId.isValid(id)) {
            throw AppError.BadRequest('Invalid business ID');
          }
  
          // Start system database session
          systemSession = await mongoose.startSession();
          await systemSession.startTransaction();
  
          const { Business, ClientInfo, RegPermit } = getSystemModels([
            ModelNames.BUSINESS,
            ModelNames.CLIENT_INFO,
            ModelNames.REG_PERMIT,
          ]);
  
          this._checkMissingModels([Business, ClientInfo, RegPermit]);
  
          // Find the business (including soft-deleted ones)
          const businessToDelete = await Business.findById(id).session(systemSession) as IBusiness;
          if (!businessToDelete) {
            throw AppError.NotFound('Business not found');
          }
  
          // Store slug before deletion for cleaning up tenant DB
          const businessSlug = businessToDelete.slug;
  
          // 1. Delete all related registration permits
          await RegPermit.deleteMany({
            $or: [
              { email: businessToDelete.email },
              { phone: businessToDelete.phone },
              { slug: businessToDelete.slug }
            ]
          }).session(systemSession);
  
          // 2. Delete the business itself
          await Business.deleteOne({ _id: id }).session(systemSession);
  
          // Register client information for audit
          const [registeredClientInfo] = await ClientInfo.create([clientInformation], { session: systemSession });
  
          if (!registeredClientInfo) {
            await this._rollbackOperations(systemSession, businessSession);
            throw AppError.UnprocessableEntity('Deletion failed - client verification issue');
          }
  
          // Commit system database transaction
          await systemSession.commitTransaction();
  
          // PHASE 2: Clean up business-specific database
          try {
            businessConnection = await dbManager.getBusinessDbConnection(businessSlug);
            businessSession = await businessConnection.startSession();
            await businessSession.startTransaction();
  
            // 1. Drop the entire business database
            await businessConnection.dropDatabase();
  
            // 2. Remove the initial connection record (if exists)
            const InitialConnectModel = businessConnection.model(
              ModelNames.INITIAL_CONNECT,
              initialConnectSchema
            );
            await InitialConnectModel.deleteMany({}).session(businessSession);
  
            await businessSession.commitTransaction();
          } catch (tenantDbError) {
            // If we can't clean up tenant DB, log it but don't fail the operation
            console.error('Tenant database cleanup failed:', tenantDbError);
          }
  
          this._sendResponse({
            res,
            statusCode: 200,
            message: `${businessToDelete.name || 'Business'} and all related data have been permanently deleted`,
            data: {
              deletedBusiness: {
                id: businessToDelete._id,
                name: businessToDelete.name,
                slug: businessToDelete.slug
              },
              clientInfo: registeredClientInfo
            },
          });
  
        } catch (error: any) {
          await this._rollbackOperations(systemSession, businessSession);
          this._catchBlockErrors(error);
        } finally {
          if (systemSession) await systemSession.endSession();
          if (businessSession) await businessSession.endSession();
          if (businessConnection) {
            try {
              await businessConnection.close();
            } catch (e) {
              console.error('Error closing business connection:', e);
            }
          }
        }
      }
    );
}

export default new ModifyBusiness();