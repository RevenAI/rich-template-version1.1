import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import BaseController from "@/controllers/base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import { validateWithJoi } from "@/utils/helpers/validateWithJoi.helper";
import { NextFunction, Request, Response } from "express";
import AsyncHandler from "express-async-handler";
import { AppError } from "@/utils/tools/appError";
import { businessRegistrationSchema } from "@/models/validators/business/business.validator";
import mongoose from "mongoose";
import { dbManager } from "@/config/db/dbConnectManager";
import initialConnectSchema from "@/models/InitialConnect.schema";
import { getClientInfo } from "@/utils/tools/getClientInfo";
import { handleNullRequestBody } from "@/utils/helpers/validations.helper";
import { userRoles } from "@/lib/userRoles";
import { IBusiness } from "@/models/SYSTEM-DB/Business.model";
import { IRegPermit } from "@/models/SYSTEM-DB/RegPermit.model";
import { validators } from "@/utils/helpers/validators/validators.helper";

/**
 * @class RegisterBusiness
 * @extends BaseController
 * @description Controller for handling business registration operations
 */
class RegisterBusiness extends BaseController {
  constructor() {
    super(ModelNames.BUSINESS);
  }

  /**
   * @desc    Register a new business
   * @route   POST /api/v1/business/register
   * @access  Public (Requires valid registration permission)
   * @param {Request} req - Express request object containing:
   *   - email: Business email already granted permission by admin
   *   - name: Business name
   *   - phone: Business phone already granted permission with the email by admin
   *   - website: Business website
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<void>} Returns response with registered business data or error
   * @throws {AppError} Various errors including validation, permission, and database errors
   */
  public registerBusiness = AsyncHandler(
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      this._setContext(req, res, next);
      let systemSession: mongoose.ClientSession | null = null;
      let businessSession: mongoose.ClientSession | null = null;
      let businessConnection: mongoose.Connection | null = null;
      let createdBusinessId: mongoose.Types.ObjectId | null = null;
      let regPerm: IRegPermit | null = null;

      try {
        const clientInformation = await getClientInfo(this._adaptExpressRequest(req));

        // Validate request body
        handleNullRequestBody({
          reqBody: req.body,
          customMsg: 'No data provided for registration',
        });
        const validated = await validateWithJoi({
          schema: businessRegistrationSchema,
          data: req.body,
        });

        const { name, email, phone: inputPhone, website } = validated;
        const phone = validators.validatePhoneNumber(inputPhone as string);

        // Start system database session
        systemSession = await mongoose.startSession();
        await systemSession.startTransaction();

        const { Business, ClientInfo, RegPermit } = getSystemModels([
          ModelNames.BUSINESS,
          ModelNames.CLIENT_INFO,
          ModelNames.REG_PERMIT,
          ModelNames.APP_SETTINGS,
        ]);

        this._checkMissingModels([Business, ClientInfo, RegPermit]);

        const permission = await this._getPermissionData(phone, email);
        const slug = permission.slug;

        // Check if business with same name/slug already exists
        const existingBusiness = await Business.findOne({ slug, name }).session(systemSession) as IBusiness;
        if (existingBusiness) {
          throw AppError.Conflict(`Business with the name: ${name} and slug: ${slug} already registered.`);
        }

        // Verify registration permission
        regPerm = await RegPermit.findOne({
          email,
          phone,
          hasRegistered: false,
        }).session(systemSession);
        
        if (!regPerm) {
          throw AppError.Forbidden(
            'Access denied: The provided email or phone number is either incorrect or the registration permission has already been used.'
          );
        }

        // Check if user has required role (BUSINESS_OWNER or ADMIN)
        this._checkRegPermission(regPerm);

         //generate passkey for and store in permision for auto user registration
         const { customerPassKey, staffPassKey } = this._generatePasskey(phone);

        // Create new business entity
        const newBusiness = new Business({
          name,
          email,
          phone,
          slug,
          website,
          customerPassKey,
          staffPassKey,
          isActive: true,
        });

        // Save business to database
        const savedBusiness = await newBusiness.save({ session: systemSession });
        createdBusinessId = savedBusiness._id as mongoose.Types.ObjectId;

        // Register client information
        const [registeredClientInfo] = await ClientInfo.create([clientInformation], { session: systemSession });

        // Verify client info registration
        if (!registeredClientInfo || !savedBusiness._id) {
          await this._rollbackOperations(systemSession, businessSession, createdBusinessId);
          throw AppError.UnprocessableEntity('Registration failed - client verification issue');
        }

        // Mark permission as used
        if (regPerm) {
          regPerm.hasRegistered = true;
          await regPerm.save({ session: systemSession });
        }

        // Commit system database transaction
        await systemSession.commitTransaction();

        // Phase 2: Business-specific database operations
        businessConnection = await dbManager.getBusinessDbConnection(savedBusiness.slug);
        businessSession = await businessConnection.startSession();
        await businessSession.startTransaction();

        const InitialConnectModel = businessConnection.model(
          ModelNames.INITIAL_CONNECT,
          initialConnectSchema
        );

        const [initialConnect] = await InitialConnectModel.create([{
          businessIdInSystemDb: savedBusiness._id,
          businessName: savedBusiness.name,
          businessSlug: savedBusiness.slug,
          isApproved: true
        }], { session: businessSession });

        // Commit business database transaction
        await businessSession.commitTransaction();

        // Prepare response data
        const responseData = {
          RegisteredBusiness: savedBusiness.toJSON(),
          BusinessTenantConnection: initialConnect,
          RegisteredClientInfo: registeredClientInfo
        };

        // Return success response
        this._sendResponse({
          res,
          statusCode: 201,
          message: `${savedBusiness.name || 'Business'} registered successfully`,
          data: responseData,
        });

      } catch (error: any) {
        // Rollback on error
        await this._rollbackOperations(systemSession, businessSession, createdBusinessId as mongoose.Types.ObjectId);
        this._catchBlockErrors(error);
      } finally {
        // Clean up sessions
        if (systemSession) await systemSession.endSession();
        if (businessSession) await businessSession.endSession();
        if (businessConnection) await businessConnection.close();
      }
    }
  );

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
   * @param {mongoose.Types.ObjectId} [businessId] - ID of the business to delete
   * @returns {Promise<void>}
   */
  private async _rollbackOperations(
    systemSession: mongoose.ClientSession | null,
    businessSession: mongoose.ClientSession | null,
    businessId?: mongoose.Types.ObjectId
  ): Promise<void> {
    try {
      if (businessSession && businessSession.inTransaction()) {
        await businessSession.abortTransaction();
        await businessSession.endSession();
      }
      
      if (systemSession && systemSession.inTransaction()) {
        // If we have a businessId, delete the created business
        if (businessId) {
          const { Business } = await getSystemModels([ModelNames.BUSINESS]);
          await Business.deleteOne({ _id: businessId }).session(systemSession);
        }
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
   * @returns {Object} Adapted request object with headers, connection, and socket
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
   * Validates registration permission role
   * @private
   * @param {IRegPermit} perm - Registration permission object
   * @throws {AppError} Throws Forbidden error if role is not BUSINESS_OWNER or ADMIN
   */
  private _checkRegPermission(perm: IRegPermit): void {
    if (!perm) throw AppError.BadRequest('Permission required');
    if (perm.role !== userRoles.ADMIN) {
      throw AppError.Forbidden(
        'Access denied: Only ADMIN privileges are required for business registration.'
      );
    }    
  }

      /**
     * Generates time-based passkeys for customers and staff using the last 6 digits of a business phone number
     * and the current time (HHmmss format).
     *
     * The resulting format is:
     * - Customer: `{last6PhoneDigits}-CUSTOMER-{HHmmss}`
     * - Staff: `{last6PhoneDigits}-STAFF-{HHmmss}`
     *
     * This is useful for generating time-sensitive identifiers or authentication keys that are unique per second.
     *
     * @private
     * @param {string} businessPhone - The business phone number.
     * @returns {{ customerPassKey: string; staffPassKey: string }} - An object containing the generated passkeys.
     * @throws {Error} If the phone number is invalid or shorter than 6 digits.
     * @example
     * const { customerPassKey, staffPassKey } = generatePasskey('08012345678');
     * // customerPassKey: '345678-CUSTOMER-141230'
     * // staffPassKey: '345678-STAFF-141230'
     */
      private _generatePasskey(businessPhone: string): { customerPassKey: string; staffPassKey: string } {
        if (!businessPhone || businessPhone.length < 6) {
          throw AppError.BadRequest('Invalid phone number: must be at least 6 digits long.'); 
        }
    
        const phoneKey = businessPhone.slice(-6);
        const now = new Date();
    
        const hour = String(now.getHours()).padStart(2, '0');
        const minute = String(now.getMinutes()).padStart(2, '0');
        const second = String(now.getSeconds()).padStart(2, '0');
        const timeKey = `${hour}${minute}${second}`; // e.g., "142359"
    
        const customerPassKey = `${phoneKey}-CUSTOMER-${timeKey}`;
        const staffPassKey = `${phoneKey}-STAFF-${timeKey}`;

        if (!staffPassKey || !customerPassKey) {
          throw AppError.UnprocessableEntity('Error generating passkey for business registration. Try later.')
        }
    
        return { customerPassKey, staffPassKey };
      }
    
}

export default new RegisterBusiness();