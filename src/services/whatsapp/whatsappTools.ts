import { Request } from "express";
import { getModel } from "@/models/getModels";
import { ModelNames } from "@/models/dbModels";
import { WhatsAppDoc } from "@/models/WhatsApp/WhatsApp.schema";
import { Model, Types } from "mongoose";
import { whatsAppStatus } from "@/lib/common.lib";
import { validators } from "@/utils/helpers/validators/validators.helper";
import config from "@/config/appConfig";
import { AppError } from "@/utils/tools/appError";
import { getUserModels } from "@/models/users/getUserModels";
import userTools from "@/utils/helpers/others/userTools.helper";

/**
 * Utility class for WhatsApp-related operations.
 * 
 * Provides convenience methods to fetch tenant-specific WhatsApp configuration
 * and ensures consistent access to WhatsApp settings in a multi-tenant environment.
 * 
 * Typical usage in request handlers:
 * 
 * ```ts
 * const waTools = new WhatsAppTools();
 * const config = await waTools.getWhatsAppConfig(req, tenantId);
 * if (!config) throw new Error("No WhatsApp config found for tenant");
 * 
 * console.log(config.phoneNumberId, config.accessToken);
 * ```
 */
class WhatsAppTools {
  /**
   * Fetch WhatsApp configuration for a given tenant.
   * 
   * @param req - Express request object (with business/tenant context)
   * @param tenantId - MongoDB ObjectId referencing the tenant
   * @param phoneNumber - Optional WhatsApp phone number ID to filter by (if tenant has multiple numbers)
   * 
   * @returns WhatsApp configuration document (`WhatsAppDoc`) for the tenant, or `null` if none is found
   * 
   * @throws Error if model context is invalid or not available
   * 
   * @example
   * // Fetch active WhatsApp config for a tenant
   * const config = await waTools.getWhatsAppConfig(req, tenant._id);
   * 
   * @example
   * // Fetch active WhatsApp config for a specific tenant + phone number
   * const config = await waTools.getWhatsAppConfig(req, tenant._id, "1234567890");
   */
  public async getWhatsAppConfig(
    req: Request,
    tenantId: Types.ObjectId,
    phoneNumber?: string
  ): Promise<WhatsAppDoc | null> {
    // Dynamically retrieve tenant-specific WhatsApp model
    const { WhatsAppModel } = await this.getWhatsAppModel(req);

    // Build query dynamically
    const query: Record<string, unknown> = {
      business: tenantId,
      status: whatsAppStatus.ACTIVE,
    };
    if (phoneNumber) {
      query.phoneNumberId = phoneNumber;
    }

    // Fetch tenant's WhatsApp config (active only)
    return await WhatsAppModel.findOne(query);
  }

  /**
   * Get the WhatsApp Mongoose model and its business object ID.
   *
   * @returns {Promise<{ WhatsAppModel: Model<WhatsAppDoc>, businessObjId?: Types.ObjectId }>}
   *
   * @example
   * const { WhatsAppModel, businessObjId } = await this._getWhatsAppModel();
   * const whatsapp = await WhatsAppModel.findOne({ businessAccountId: businessObjId });
   */
  public async getWhatsAppModel(req: Request): Promise<{ WhatsAppModel: Model<WhatsAppDoc>; businessObjId?: Types.ObjectId }> {
    const { model, businessObjId } = await getModel<WhatsAppDoc>(req, ModelNames.WHATSAPP);
    validators.validateModelContext([model], businessObjId);

//debugging
console.debug('[whatsAppTools @ getWhatsAppModel] Debugging whatsapp config', {model, businessObjId})

    return { WhatsAppModel: model, businessObjId };
  }


/**
 * Checks if a user's 24-hour WhatsApp conversation window is still open.
 *
 * @param req - Express request object
 * @param recipientNumber - User's phone number
 * @returns boolean - true if window is open, false otherwise
 * @throws AppError.BadRequest | AppError.NotFound
 *
 * @example
 * // Inside an Express route
 * const isOpen = await this.is24HourWindowOpen(req, '+2348012345678');
 * if (isOpen) {
 *   console.log("24-hour window is still open");
 * } else {
 *   console.log("24-hour window has expired");
 * }
 *
 * @example
 * // Using in conditional logic
 * if (await this.is24HourWindowOpen(req, '+1234567890')) {
 *   // send reply via WhatsApp
 * } else {
 *   // start a new conversation flow
 * }
 */
public async is24HourWindowOpen(req: Request, recipientNumber: string): Promise<boolean> {
  if (!req.businessContext || !req.businessDb) {
    throw AppError.BadRequest('Business context not found');
  }

  // Clean and validate the phone number
  const cleanedNumber = validators.validatePhoneNumber(recipientNumber);

  //debugging
  console.log('[WhatsAppTools @ is24HourWindowOpen] Pnone number for query', {
    cleanedNumber
  })

  // Find the user in any relevant collection
  //const result = await userTools.findUserAcrossCollections(req, { phone: cleanedNumber });
  const result = await userTools.retrieveUserOrDoPartialReg(req, cleanedNumber);
  
   //debugging
  console.log('[WhatsAppTools @ is24HourWindowOpen] result from findUserAcrossCollections', {
    result
  })

  if (!result?.user) {
    throw AppError.NotFound('User not found');
  }

  const user = result.user;

  // Check if lastConversationExpiresAt exists and is in the future
  if (!user.lastConversationExpiresAt) return false;

  return new Date() < new Date(user.lastConversationExpiresAt);
}


}


export const waTools = new WhatsAppTools();

//exprt the raw class
export default WhatsAppTools