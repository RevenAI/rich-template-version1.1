import config from "@/config/appConfig";
import { NextFunction, Request, Response } from "express";
import BaseController from "../base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import { ExtendedDocument, getModels } from "@/models/getModels";
import userTools from "@/utils/helpers/others/userTools.helper";
import { AppError } from "@/utils/tools/appError";
import { IWhatsAppMessageDoc } from "@/models/WhatsApp/Message.schema";
import { IWhatsAppConversationDoc } from "@/models/WhatsApp/Conversation.schema";
import { conversationOrigin } from "@/lib/common.lib";
import { Types, Model } from "mongoose";
import { IBusinessOwner, ICustomer, IStaff } from "@/types/users/IUsers.type";
import { mongooseModel } from "@/types/schema/mongoose";
import { webhookServices } from "@/services/webhook/webhook.service";
import { toObjectId } from "@/utils/tools/idConverter";
import { validators } from "@/utils/helpers/validators/validators.helper";

type UserModelType = Model<IBusinessOwner | ICustomer | IStaff>;
type UserDocType = IBusinessOwner | ICustomer | IStaff;

class WhatsAppWebhookController extends BaseController {
  private verifyToken: string;

  constructor() {
    super(ModelNames.WHATSAPP);
    this.verifyToken = config.webhook.verifyToken;
    if (!this.verifyToken) {
      throw AppError.BadRequest("Missing WEBHOOK_VERIFY_TOKEN in environment variables");
    }
  }

  /**
   * GET /api/v1/webhook/whatsapp
   * Handles webhook verification handshake from Meta
   * 
   * @param req - Express request object
   * @param res - Express response object
   */
  public verify = (req: Request, res: Response): void => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    if (mode === "subscribe" && token === this.verifyToken) {
      console.log("[WhatsAppWebhookController @ verify] Webhook verified!");
      res.status(200).send(challenge);
    } else {
      console.warn("[WhatsAppWebhookController @ verify] Webhook verification failed");
      res.sendStatus(403);
    }
  };

  /**
   * POST /api/v1/webhook/whatsapp
   * Handles incoming webhook events (WhatsApp messages, statuses, conversations)
   * 
   * @param req - Express request object
   * @param res - Express response object
   * @param next - Express next function
   */
  public handleEvent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      console.log("[WhatsAppWebhookController @ handleEvent] 📩 Incoming webhook event:", JSON.stringify(req.body, null, 2));

      // Validate webhook object type
      if (req.body.object !== "whatsapp_business_account") {
        console.log("[WhatsAppWebhookController @ handleEvent] Ignoring non-WhatsApp webhook event");
        res.sendStatus(200);
        return;
      }

      // Get required models
      const { models, missing, businessObjId } = await getModels(req, [
        ModelNames.WHATSAPP_CONVERSATION, 
        ModelNames.WHATSAPP_MESSAGE
      ]);
      
      if (missing.length > 0) {
        console.warn(`[WhatsAppWebhookController @ handleEvent] Missing models: ${missing.join(", ")}`);
        throw AppError.NotFound(`Required models not found: ${missing.join(", ")}`);
      }

      if (!businessObjId) {
        throw AppError.NotFound('Business ID not found in request');
      }

      // Type-safe model extraction with proper casting
      const modelsRecord = models as Record<string, mongooseModel<ExtendedDocument>>;
      
      // Cast to unknown first to avoid direct type conflicts
      const ConversationModel = modelsRecord[ModelNames.WHATSAPP_CONVERSATION] as unknown as Model<IWhatsAppConversationDoc>;
      const MessageModel = modelsRecord[ModelNames.WHATSAPP_MESSAGE] as unknown as Model<IWhatsAppMessageDoc>;

      if (!ConversationModel || !MessageModel) {
        throw AppError.NotFound('Required conversation or message model not found');
      }

      // Process all entries
      for (const entry of req.body.entry) {
        for (const change of entry.changes) {
          const value = change.value;

          // 1 Handle inbound messages
          if (value.messages) {
            for (const msg of value.messages) {
              try {
                const from = validators.validatePhoneNumber(msg.from);
                const waMessageId = msg.id;

                // Use the user phone to find the user and get the model where the user is found
                let result = await userTools.findUserAcrossCollections(req, { phone: from });
                
                if (!result.user || !result.model) {
                  result = await userTools.retrieveUserOrDoPartialReg(req, from);
                  
                  if (!result.user || !result.model) {
                    console.warn(`[WhatsAppWebhookController @ handleEvent] User not found for phone: ${from}, message will not be processed`);
                    continue;
                  }
                }

                const UserModel = result.model;

                // Convert user ID to ObjectId if it's a string
                const userId = typeof result.user._id === 'string' 
                  ? toObjectId(result.user._id) 
                  : result.user._id;

                // Persist conversation info (if present)
                let conversationDoc: IWhatsAppConversationDoc | null = null;
                if (value.conversations && value.conversations.length > 0) {
                  conversationDoc = await this.upsertConversation(
                    ConversationModel, 
                    businessObjId, 
                    value.conversations[0],
                    userId
                  );
                }

                //Update user with conversation information
                const userDoc = await this.updateUserWithConversation(
                  UserModel, 
                  businessObjId, 
                  from, 
                  conversationDoc || { 
                    conversationId: `temp-${waMessageId}`,
                    expirationTimestamp: new Date(Date.now() + 24 * 60 * 60 * 1000),
                    origin: conversationOrigin.USER_INITIATED,
                    _id: new Types.ObjectId(),
                    business: businessObjId,
                    user: userId,
                  } as unknown as IWhatsAppConversationDoc
                );

                if (!userDoc) {
                  console.warn(`[WhatsAppWebhookController @ handleEvent] Failed to update user with phone: ${from}`);
                  continue;
                }

                // Store message
                await this.createMessage(
                  MessageModel,
                  businessObjId,
                  msg,
                  userDoc,
                  conversationDoc,
                  'inbound'
                );

                console.log(`[WhatsAppWebhookController @ handleEvent] Processed inbound message from ${from}`);
              } catch (error: any) {
                console.error(`[WhatsAppWebhookController @ handleEvent] Error processing message: ${error.message}`);
              }
            }
          }

          // 2 Handle message status updates
          if (value.statuses) {
            for (const status of value.statuses) {
              try {
                await MessageModel.findOneAndUpdate(
                  { business: businessObjId, messageId: status.id },
                  { 
                    $set: { 
                      status: status.status, 
                      updatedAt: new Date() 
                    } 
                  },
                  { runValidators: true }
                );
                console.log(`[WhatsAppWebhookController @ handleEvent] Updated message status: ${status.id} -> ${status.status}`);
              } catch (error: any) {
                console.error(`[WhatsAppWebhookController @ handleEvent] Error updating message status: ${error.message}`);
              }
            }
          }
        }
      }

      console.log("[WhatsAppWebhookController @ handleEvent] Webhook processing completed successfully");
      res.sendStatus(200);
    } catch (err) {
      console.error("[WhatsAppWebhookController @ handleEvent] Webhook handling error:", err);
      
      // Send appropriate error response
      if (err instanceof AppError) {
        res.status(err.statusCode).json({
          error: err.message,
          status: 'error'
        });
      } else {
        res.status(500).json({
          error: 'Internal server error processing webhook',
          status: 'error'
        });
      }
      
      next(err);
    }
  };

  //=====================================================================================

  
  /**
   * Creates or updates a conversation document
   * 
   * @param ConversationModel - The conversation model
   * @param businessObjId - Business ObjectId
   * @param conv - Conversation data from webhook
   * @param userId - User ID
   * @returns The conversation document
   */
  private async upsertConversation(
    ConversationModel: Model<IWhatsAppConversationDoc>,
    businessObjId: Types.ObjectId,
    conv: any,
    userId: Types.ObjectId
  ): Promise<IWhatsAppConversationDoc> {
    const result = await ConversationModel.findOneAndUpdate(
      { business: businessObjId, conversationId: conv.id },
      {
        $set: {
          business: businessObjId,
          user: userId,
          conversationId: conv.id,
          expirationTimestamp: conv.expiration_timestamp
            ? new Date(Number(conv.expiration_timestamp) * 1000)
            : new Date(Date.now() + 24 * 60 * 60 * 1000), // Default 24h if not provided
          origin: conv.origin?.type || conversationOrigin.USER_INITIATED,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    
    if (!result) {
      throw new Error("Failed to upsert conversation");
    }
    
    return result;
  }

  /**
   * Updates user with conversation information
   * 
   * @param UserModel - The user model
   * @param businessObjId - Business ObjectId
   * @param phone - User phone number
   * @param conversationDoc - Conversation document
   * @returns The updated user document
   */
  private async updateUserWithConversation(
    UserModel: UserModelType,
    businessObjId: Types.ObjectId,
    phone: string,
    conversationDoc: IWhatsAppConversationDoc
  ): Promise<UserDocType | null> {
    return UserModel.findOneAndUpdate(
      { business: businessObjId, phone },
      {
        $set: {
          business: businessObjId,
          phone,
          lastConversationId: conversationDoc.conversationId,
          lastConversationExpiresAt: conversationDoc.expirationTimestamp,
          lastConversationOrigin: conversationDoc.origin,
          updatedAt: new Date()
        }
      },
      { upsert: false, new: true, runValidators: true }
    );
  }

  /**
   * Creates a message document
   * 
   * @param MessageModel - The message model
   * @param businessObjId - Business ObjectId
   * @param msg - Message data from webhook
   * @param userDoc - User document
   * @param conversationDoc - Conversation document
   * @param direction - Message direction
   * @returns The created message document
   */
  private async createMessage(
    MessageModel: Model<IWhatsAppMessageDoc>,
    businessObjId: Types.ObjectId,
    msg: any,
    userDoc: UserDocType,
    conversationDoc: IWhatsAppConversationDoc | null,
    direction: 'inbound' | 'outbound' = 'inbound'
  ): Promise<IWhatsAppMessageDoc> {
    return MessageModel.create({
      business: businessObjId,
      conversation: conversationDoc ? conversationDoc._id : null,
      user: userDoc._id,
      messageId: msg.id,
      from: msg.from,
      to: msg.to || msg.recipient_id,
      direction,
      type: msg.type,
      body: msg.text?.body || msg[msg.type] || null,
      timestamp: new Date(Number(msg.timestamp) * 1000),
      status: direction === 'inbound' ? 'received' : 'sent'
    });
  }


}

export default new WhatsAppWebhookController();