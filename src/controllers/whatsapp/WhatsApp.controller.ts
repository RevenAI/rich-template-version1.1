import { Response, Request, NextFunction } from "express";
import { AppError } from "@/utils/tools/appError";
import { Notifications, notifications, WhatsAppStatus, whatsAppStatus } from "@/lib/common.lib";
import BaseController from "@/controllers/base/Base.controller";
import { WhatsAppDoc } from "@/models/WhatsApp/WhatsApp.schema";
import { ModelNames } from "@/models/dbModels";
import { validators } from "@/utils/helpers/validators/validators.helper";
import { userRoles } from "@/lib/userRoles";
import { authRequest } from "@/services/global/authRequest.global";
import { formatString, handleNullRequestBody, sanitizeString } from "@/utils/helpers/validations.helper";
import { ClientSession } from "mongoose";
import paginateResponse from "@/middlewares/global/paginateResponse";
import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import { waTools } from "@/services/whatsapp/whatsappTools";
import { isProdMode } from "@/config/appConfig";

interface WhatsAppConfigValue {
    businessAccountId: string; 
    phoneNumberId: string; 
    accessToken: string;
    status: WhatsAppStatus;
    notification: Notifications;
}

class WhatsAppController extends BaseController {
  constructor() {
    super(ModelNames.WHATSAPP);
  }

  /**
   * @typedef {Object} WhatsAppConfigResponse
   * @property {string} _id - Configuration ID
   * @property {Types.ObjectId} business - Business ID
   * @property {string} businessAccountId - WhatsApp Business Account ID
   * @property {string} phoneNumberId - WhatsApp Phone Number ID
   * @property {string} status - Configuration status (active/inactive)
   * @property {Date} createdAt - Creation timestamp
   * @property {Date} updatedAt - Last update timestamp
   * 
   * @route POST /api/v1/whatsapp/config
   * @description Creates a new WhatsApp for Business configuration
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} Created WhatsApp configuration
   * @swagger
   * /api/v1/whatsapp/config:
   */
  public createWhatsAppForBusiness = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    let session: ClientSession | undefined;
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);
 
      await authRequest._authorizeAdminRequest(req, res, next, {
        requiredRoles: [userRoles.ADMIN],
        checkStatus: true
      });

      session = await req.businessDb?.startSession();
      if (session) await session.startTransaction();

      handleNullRequestBody({ 
        reqBody: req.body, 
        customMsg: 'No value provided for business WhatsApp registration' 
      });

      const { 
        businessAccountId, 
        phoneNumberId, 
        accessToken, 
        notification 
    }: WhatsAppConfigValue = req.body;
      validators.validateRequiredFields(
        req,
        ["businessAccountId", "phoneNumberId", "accessToken"]
      );

      const config = this.normalizeWhatsAppConfigValues(
        businessAccountId,
        phoneNumberId,
        accessToken,
        notification,
        true
      );

     if (isProdMode) {
        if (!(await this.isBusinessExist(phoneNumberId))) {
        throw AppError.NotFound(
            'No business found for the provided business phone number'
        );
      }
     }

      const { WhatsAppModel, businessObjId } = await waTools.getWhatsAppModel(req);

      await validators.checkDuplicateEntities(
        WhatsAppModel,
        { 
          businessAccountId: config.businessAccountId,
          phoneNumberId: config.phoneNumberId 
        },
        {
          businessId: businessObjId,
          fieldAliases: { 
            businessAccountId: 'WhatsApp Business Account ID', 
            phoneNumberId: 'Phone Number ID for WhatsApp' 
          }
        }
      );

      const newWhatsAppConfig = await WhatsAppModel.create([{
        business: businessObjId,
        businessAccountId: config.businessAccountId,
        phoneNumberId: config.phoneNumberId,
        accessToken: config.accessToken,
        notification: config.notification || notifications.NO_NOTIFICATION,
        status: whatsAppStatus.ACTIVE,
      }], { session });

      if (session) await session.commitTransaction();

      this._sendResponse({
        res,
        statusCode: 201,
        message: "WhatsApp for Business configuration created successfully",
        data: newWhatsAppConfig[0],
      });
    } catch (error: any) {
      if (session) await session.abortTransaction();
      this._catchBlockErrors(error, session);
    } finally {
      if (session) session.endSession();
    }
  }

  /**
   * @route PUT /api/v1/whatsapp/config/:id
   * @description Updates an existing WhatsApp for Business configuration
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} Updated WhatsApp configuration
   */
  public updateBusinessWhatsApp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    let session: ClientSession | undefined;
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

     await authRequest._authorizeAdminRequest(req, res, next, {
     requiredRoles: [userRoles.ADMIN],
     checkStatus: true
     });

      session = await req.businessDb?.startSession();
      if (session) await session.startTransaction();

      const { id } = req.params;
      this._isValidObjectId(id);

      handleNullRequestBody({ 
        reqBody: req.body, 
        customMsg: 'No value provided for business WhatsApp updates'
      });
      const { businessAccountId, phoneNumberId, accessToken, notification, status }: WhatsAppConfigValue = req.body;

      const { WhatsAppModel, businessObjId } = await waTools.getWhatsAppModel(req);;

      const config = this.normalizeWhatsAppConfigValues(
        businessAccountId,
        phoneNumberId,
        accessToken,
        notification,
        false,
      );

      if (phoneNumberId && isProdMode) {
          if (!(await this.isBusinessExist(phoneNumberId))) {
        throw AppError.NotFound(
            'No business found for the provided business phone number'
        );
      }
      }

      if (businessAccountId || phoneNumberId) {
        await validators.checkDuplicateEntities(
          WhatsAppModel,
          { 
            ...(config.businessAccountId && { businessAccountId: config.businessAccountId }),
            ...(config.phoneNumberId && { phoneNumberId: config.phoneNumberId }),
            _id: { $ne: id }
          },
          {
            businessId: businessObjId,
            fieldAliases: { 
              businessAccountId: 'WhatsApp Business Account ID', 
              phoneNumberId: 'Phone Number ID for WhatsApp' 
            }
          }
        );
      }

      const updateData: Partial<WhatsAppDoc> = {};
      if (config.businessAccountId) updateData.businessAccountId = config.businessAccountId;
      if (config.phoneNumberId) updateData.phoneNumberId = config.phoneNumberId;
      if (config.accessToken) updateData.accessToken = config.accessToken;
      if (config.notification) updateData.notification = config.notification;
      if (status && Object.values(whatsAppStatus).includes(status)) updateData.status = status as WhatsAppStatus;

      const updatedConfig = await WhatsAppModel.findByIdAndUpdate(
        id,
        updateData,
        { new: true, session }
      );

      if (!updatedConfig) {
        throw AppError.NotFound(
          'WhatsApp configuration not found or already deleted'
        );
      }

      if (session) await session.commitTransaction();

      this._sendResponse({
        res,
        message: "WhatsApp configuration updated successfully",
        data: updatedConfig,
      });
    } catch (error: any) {
      if (session) await session.abortTransaction();
      this._catchBlockErrors(error, session);
    } finally {
      if (session) session.endSession();
    }
  }

/**
 * @route GET /api/v1/whatsapp/config
 * @description Gets all WhatsApp configurations for the current business with pagination, 
 * sorting and filtering capabilities. Automatically scoped to the current business context.
 * @access Private (Admin only)
 * @param {Request} req - Express request object
 * @param {Response} res - Express response object
 * @param {NextFunction} next - Express next function
 * 
 * @example <caption>Basic pagination</caption>
 * // Get first page with 10 items
 * GET /api/v1/whatsapp/config?page=1&limit=10
 * 
 * @example <caption>Sorting</caption>
 * // Sort by businessAccountId ascending
 * GET /api/v1/whatsapp/config?sort=businessAccountId
 * 
 * // Sort by creation date (newest first)
 * GET /api/v1/whatsapp/config?sort=-createdAt
 * 
 * @example <caption>Filtering</caption>
 * // Get only active configurations
 * GET /api/v1/whatsapp/config?status=active
 * 
 * // Search for specific phone number (partial match)
 * GET /api/v1/whatsapp/config?phoneNumberId=12345
 * 
 * @example <caption>Combined query</caption>
 * // Get 2nd page of active configs sorted newest first
 * GET /api/v1/whatsapp/config?page=2&limit=5&sort=-createdAt&status=active
 * 
 */
public getAllBusinessWhatsApp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    this._setContext(req, res, next);
    this._setRequestContext(req);

    await authRequest._authorizeAdminRequest(req, res, next, {
      requiredRoles: [userRoles.ADMIN],
      checkStatus: false
    });

    const { WhatsAppModel, businessObjId } = await waTools.getWhatsAppModel(req);

    // Create and execute the pagination handler
    const handler = paginateResponse<WhatsAppDoc>(
      WhatsAppModel,
      [userRoles.ADMIN],
      ['businessAccountId', 'phoneNumberId', 'status'],
      undefined, // No population needed
      {
        sensitiveFields: ['accessToken', '__v'],
        defaultFilters: { business: businessObjId },
        exactMatchFields: ['status']
      }
    );

    // The handler will manage the response directly
    await handler(req, res, next);
  } catch (error: any) {
    this._catchBlockErrors(error);
  }
}

  /**
   * @route GET /api/v1/whatsapp/config/:id
   * @description Gets a single WhatsApp configuration by ID
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} WhatsApp configuration
   */
  public getOneBusinessWhatsApp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      const { id } = req.params;
      this._isValidObjectId(id);

      await authRequest._authorizeAdminRequest(req, res, next, {
        requiredRoles: [userRoles.ADMIN],
        checkStatus: true
      });

      const { WhatsAppModel, businessObjId } = await waTools.getWhatsAppModel(req);

      const config = await WhatsAppModel.findOne({
        _id: id,
        business: businessObjId
      });

      if (!config) {
        throw AppError.NotFound("WhatsApp configuration not found");
      }

      this._sendResponse({
        res,
        message: "WhatsApp configuration retrieved successfully",
        data: config,
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @route DELETE /api/v1/whatsapp/config/:id
   * @description Deletes a WhatsApp configuration by ID
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} Success message
   */
  public deleteBusinessWhatsApp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    let session: ClientSession | undefined;
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      await authRequest._authorizeAdminRequest(req, res, next, {
      requiredRoles: [userRoles.ADMIN],
      checkStatus: true
      });

      session = await req.businessDb?.startSession();
      if (session) await session.startTransaction();

      const { id } = req.params;
      this._isValidObjectId(id);

      const { WhatsAppModel, businessObjId } = await waTools.getWhatsAppModel(req);

      const deletedConfig = await WhatsAppModel.findOneAndDelete({
        _id: id,
        business: businessObjId
      }, { session });

      if (!deletedConfig) {
        throw AppError.NotFound("WhatsApp configuration not found");
      }

      if (session) await session.commitTransaction();

      this._sendResponse({
        res,
        message: "WhatsApp configuration deleted successfully",
      });
    } catch (error: any) {
      if (session) await session.abortTransaction();
      this._catchBlockErrors(error, session);
    } finally {
      if (session) session.endSession();
    }
  }

/**
 * Validate and sanitize WhatsApp configuration values
 * @private
 * @param businessAccountId - WhatsApp Business Account ID
 * @param phoneNumberId - WhatsApp Phone Number ID
 * @param accessToken - WhatsApp access token
 * @param notification - Notification input to validate (optional)
 * @param isCreate - Whether this is for creation (default: false)
 * @returns Normalized configuration values
 * @throws {AppError.BadRequest} If required fields are missing or invalid
 */
private normalizeWhatsAppConfigValues(
  businessAccountId?: string,
  phoneNumberId?: string,
  accessToken?: string,
  notification?: Notifications,
  isCreate: boolean = false
): {
  businessAccountId: string | null;
  phoneNumberId: string | null;
  accessToken: string | null;
  notification: Notifications | null;
} {
  if (
    isCreate &&
    (!businessAccountId || !phoneNumberId || !accessToken || !notification)
  ) {
    throw AppError.BadRequest("All fields are required for creation");
  }

  return {
    businessAccountId: businessAccountId
      ? sanitizeString(businessAccountId)
      : null,

    phoneNumberId: phoneNumberId
      ? validators.validatePhoneNumber(phoneNumberId)
      : null,

    accessToken: accessToken ? accessToken.trim() : null,

    notification: notification
      ? this.validateNotificationInput(notification)
      : null,
  };
}

  /**
 * Checks if a business exists by its phone number.
 *
 * @param {string} businessPhone - The phone number of the business to check.
 * @returns {Promise<boolean>} Returns true if the business exists, false otherwise.
 * @throws {AppError.BadRequest} Throws if the phone number is missing.
 *
 * @example
 * const exists = await this.isBusinessExist("+1234567890");
 * if (exists) {
 *   console.log("Business exists");
 * } else {
 *   console.log("Business does not exist");
 * }
 */
private async isBusinessExist(businessPhone: string): Promise<boolean> {
  if (!businessPhone) {
    throw AppError.BadRequest("Business Phone is required");
  }

  const { Business } = getSystemModels([ModelNames.BUSINESS]);
  const business = await Business.findOne({ phone: businessPhone });

  return !!business; // returns true if business exists, false otherwise
}

/**
 * Validates and sanitizes a notification input.
 *
 * @param input - The notification input to validate.
 * @returns The sanitized and validated notification value.
 * @throws {AppError.BadRequest} If input is missing or invalid.
 */
private validateNotificationInput(input: Notifications): Notifications {
  if (!input) {
    throw AppError.BadRequest('Notifications input is required');
  }

  const validInput = sanitizeString(formatString(input, 3)) as Notifications;

  // Ensure the input matches one of the allowed notifications values
  if (!Object.values(notifications).includes(validInput)) {
    throw AppError.BadRequest(
      'The provided notifications option is not recognized'
    );
  }

  return validInput; 
}


}

export default new WhatsAppController();