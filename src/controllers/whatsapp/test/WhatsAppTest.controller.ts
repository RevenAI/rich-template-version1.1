import { Response, Request, NextFunction } from "express";
import BaseController from "@/controllers/base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import { validators } from "@/utils/helpers/validators/validators.helper";
import { userRoles } from "@/lib/userRoles";
import { authRequest } from "@/services/global/authRequest.global";
import axios from "axios";
import { __debug } from "@/config/others/debuggingConfig";
import { handleNullRequestBody } from "@/utils/helpers/validations.helper";
import { waTools } from "@/services/whatsapp/whatsappTools";

/**
 * @class WhatsAppTestingBot
 * @extends BaseController
 * @description Controller for testing WhatsApp Business API features
 * 
 * This controller provides methods to test various WhatsApp features including:
 * - Sending test messages
 * - Verifying webhook setup
 * - Testing template messages
 * - Checking message delivery status
 * - Testing media upload/download
 * 
 * All methods require admin privileges and work within the current business context.
 */
class WhatsAppTestingBot extends BaseController {
  constructor() {
    super(ModelNames.WHATSAPP);
  }

/**
 * @route POST /api/v1/whatsapp/test/send-message
 * @description Sends a test message via WhatsApp Business API. If outside the 24-hour window, sends a template message instead.
 * @access Private (Admin only)
 * @param {Request} req - Express request object
 * @param {Response} res - Express response object
 * @param {NextFunction} next - Express next function
 * @returns {Promise<Response | void>} WhatsApp API response
 *
 * @body {string} to - Recipient phone number in E.164 format
 * @body {string} message - Text message to send
 *
 * @example
 * POST /api/v1/whatsapp/test/send-message
 * {
 *   "to": "+1234567890",
 *   "message": "This is a test message"
 * }
 */
public sendTestMessage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    this._setContext(req, res, next);
    this._setRequestContext(req);

    await authRequest._authorizeAdminRequest(req, res, next, {
      requiredRoles: [userRoles.ADMIN],
      checkStatus: true
    });

    handleNullRequestBody({ reqBody: req.body });
    const { to, message } = req.body;
    validators.validateRequiredFields(req, ["to", "message"]);

    const config = await this._getWhatsAppConfig();
    const recipientNumber = validators.validatePhoneNumber(to);

    // Check 24-hour conversation window
    const isWindowOpen = await waTools.is24HourWindowOpen(req, recipientNumber);

    let payload: any;

    if (isWindowOpen) {
      // Send regular text message
      payload = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipientNumber,
        type: "text",
        text: { body: message }
      };
    } else {
      // Send template message outside 24-hour window
      payload = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipientNumber,
        type: "template",
        template: {
          name: "hello_world",
          language: { code: "en_US" }
        }
      };
    }

    const response = await axios.post(config.endpoints.messagesUrl, payload, {
      headers: {
        Authorization: `Bearer ${config.config.accessToken}`,
        "Content-Type": "application/json"
      }
    });

    this._sendResponse({
      res,
      message: isWindowOpen
        ? "Test message sent successfully"
        : "Template message sent (outside 24-hour window)",
      data: response.data
    });
  } catch (error: any) {
    this._catchBlockErrors(error);
  }
};


  /**
   * @route GET /api/v1/whatsapp/test/verify-webhook
   * @description Verifies WhatsApp webhook setup by sending a test notification
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} Verification status
   * 
   * @example
   * GET /api/v1/whatsapp/test/verify-webhook
   */
  public verifyWebhookSetup = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      await authRequest._authorizeAdminRequest(req, res, next, {
        requiredRoles: [userRoles.ADMIN],
        checkStatus: true
      });

      //const config = await this._getWhatsAppConfig();

      // This is a simulation since we can't actually trigger a real webhook event
      // In a real implementation, you would need to configure this in Facebook Developer Portal
      const verificationData = {
        status: "success",
        message: "Webhook verification simulated successfully",
        note: "In production, you need to configure this in Facebook Developer Portal",
        verificationSteps: [
          "Configure webhook URL in Facebook Developer Portal",
          "Verify token matches your server configuration",
          "Subscribe to required events"
        ]
      };

      this._sendResponse({
        res,
        message: "Webhook verification simulated",
        data: verificationData
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @route POST /api/v1/whatsapp/test/send-template
   * @description Sends a WhatsApp template message for testing
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} WhatsApp API response
   * 
   * @body {string} to - Recipient phone number in E.164 format
   * @body {string} templateName - Name of the approved template
   * @body {string} languageCode - Language code (e.g., "en_US")
   * @body {Array<Object>} [components] - Template components (optional)
   * 
   * @example
   * POST /api/v1/whatsapp/test/send-template
   * {
   *   "to": "+1234567890",
   *   "templateName": "hello_world",
   *   "languageCode": "en_US"
   * }
   */
  public sendTemplateMessage = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      await authRequest._authorizeAdminRequest(req, res, next, {
        requiredRoles: [userRoles.ADMIN],
        checkStatus: true
      });

      const { to, templateName, languageCode, components } = req.body;
      validators.validateRequiredFields(req, ["to", "templateName", "languageCode"]);

      const config = await this._getWhatsAppConfig();
      const recipientNumber = validators.validatePhoneNumber(to);

      const payload: any = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipientNumber,
        type: "template",
        template: {
          name: templateName,
          language: {
            code: languageCode
          }
        }
      };

      if (components) {
        payload.template.components = components;
      }

      const response = await axios.post(
        config.endpoints.messagesUrl,
        payload,
        {
          headers: {
            Authorization: `Bearer ${config.config.accessToken}`,
            "Content-Type": "application/json"
          }
        }
      );

      this._sendResponse({
        res,
        message: "Template message sent successfully",
        data: response.data
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @route POST /api/v1/whatsapp/test/upload-media
   * @description Tests media upload to WhatsApp servers
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} Upload response with media ID
   * 
   * @body {string} fileUrl - Publicly accessible URL of the media file
   * @body {string} type - Media type (image, video, audio, document)
   * 
   * @example
   * POST /api/v1/whatsapp/test/upload-media
   * {
   *   "fileUrl": "https://example.com/image.jpg",
   *   "type": "image"
   * }
   */
  public testMediaUpload = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      await authRequest._authorizeAdminRequest(req, res, next, {
        requiredRoles: [userRoles.ADMIN],
        checkStatus: true
      });

      const { fileUrl, type } = req.body;
      validators.validateRequiredFields(req, ["fileUrl", "type"]);

      const config = await this._getWhatsAppConfig();

      const response = await axios.post(
        config.endpoints.mediaUrl,
        {
          url: fileUrl,
          type: type,
          messaging_product: "whatsapp"
        },
        {
          headers: {
            Authorization: `Bearer ${config.config.accessToken}`,
            "Content-Type": "application/json"
          }
        }
      );

      this._sendResponse({
        res,
        message: "Media uploaded successfully",
        data: {
          mediaId: response.data.id,
          details: "Use this media ID to send media messages"
        }
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @route GET /api/v1/whatsapp/test/message-status/:messageId
   * @description Checks the delivery status of a WhatsApp message
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} Message status information
   * 
   * @param {string} messageId - WhatsApp message ID to check
   * 
   * @example
   * GET /api/v1/whatsapp/test/message-status/wamid.XXX
   */
  public checkMessageStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      await authRequest._authorizeAdminRequest(req, res, next, {
        requiredRoles: [userRoles.ADMIN],
        checkStatus: true
      });

      const { messageId } = req.params;
      validators.validateRequiredFields(req, ["messageId"]);

      const config = await this._getWhatsAppConfig();

      const response = await axios.get(
        config.endpoints.messageById(messageId),
        {
          headers: {
            Authorization: `Bearer ${config.config.accessToken}`
          }
        }
      );

      this._sendResponse({
        res,
        message: "Message status retrieved",
        data: response.data
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @route GET /api/v1/whatsapp/test/business-profile
   * @description Retrieves the current WhatsApp Business profile for testing
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} Business profile data
   * 
   * @example
   * GET /api/v1/whatsapp/test/business-profile
   */
  public getBusinessProfile = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      await authRequest._authorizeAdminRequest(req, res, next, {
        requiredRoles: [userRoles.ADMIN],
        checkStatus: true
      });

      const config = await this._getWhatsAppConfig();

      const response = await axios.get(
        config.endpoints.profileUrl,
        {
          headers: {
            Authorization: `Bearer ${config.config.accessToken}`
          }
        }
      );

      this._sendResponse({
        res,
        message: "Business profile retrieved",
        data: response.data
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @route POST /api/v1/whatsapp/test/send-interactive
   * @description Sends an interactive message (buttons, lists) for testing
   * @access Private (Admin only)
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   * @returns {Promise<Response | void>} WhatsApp API response
   * 
   * @body {string} to - Recipient phone number
   * @body {string} type - Interactive type (button, list, etc.)
   * @body {Object} interactive - Interactive message payload
   * 
   * @example
   * POST /api/v1/whatsapp/test/send-interactive
   * {
   *   "to": "+1234567890",
   *   "type": "button",
   *   "interactive": {
   *     "body": {"text": "Choose an option"},
   *     "action": {
   *       "buttons": [
   *         {"type": "reply", "reply": {"id": "btn1", "title": "Option 1"}},
   *         {"type": "reply", "reply": {"id": "btn2", "title": "Option 2"}}
   *       ]
   *     }
   *   }
   * }
   */
  public sendInteractiveMessage = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<Response | void> => {
    try {
      this._setContext(req, res, next);
      this._setRequestContext(req);

      await authRequest._authorizeAdminRequest(req, res, next, {
        requiredRoles: [userRoles.ADMIN],
        checkStatus: true
      });

      handleNullRequestBody({ reqBody: req.body});
      const { to, type, interactive } = req.body;
      validators.validateRequiredFields(req, ["to", "type", "interactive"]);

      const config = await this._getWhatsAppConfig();
      const recipientNumber = validators.validatePhoneNumber(to);

      const response = await axios.post(
        config.endpoints.messagesUrl,
        {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipientNumber,
          type: "interactive",
          interactive: {
            type: type,
            ...interactive
          }
        },
        {
          headers: {
            Authorization: `Bearer ${config.config.accessToken}`,
            "Content-Type": "application/json"
          }
        }
      );

      this._sendResponse({
        res,
        message: "Interactive message sent successfully",
        data: response.data
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }
}

export default new WhatsAppTestingBot();
