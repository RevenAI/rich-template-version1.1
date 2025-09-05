import mongoose, { Schema, Document, Types, HydratedDocument } from "mongoose";
import { getMongooseSchemaOptions } from "@/models/services/schemaOptions";
import { notifications, whatsAppStatus, WhatsAppStatus, Notifications } from "@/lib/common.lib";

export interface IWhatsAppSchema extends Document {
  business: Types.ObjectId;               // Internal tenant ID in the system
  businessAccountId: string;      // WhatsApp Business Account ID (WABA)
  phoneNumberId: string;          // WhatsApp Phone Number ID
  accessToken: string;            // Permanent access token (from tenant’s WABA)
  status: WhatsAppStatus;  // Control if tenant is enabled
  notification: Notifications;
}

/**
 * Hydrated Mongoose document type for WhatsApp schema
 * Combines the IWhatsAppSchema interface with Mongoose's built-in helpers.
 */
export type WhatsAppDoc = HydratedDocument<IWhatsAppSchema> & Record<string, unknown>;

const WHATSAPP_STATUS = Object.values(whatsAppStatus);
const NOTIFICATION_OPTIONS = Object.values(notifications);

const whatsAppSchema: Schema = new Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    businessAccountId: {
      type: String,
      required: true,
    },
    phoneNumberId: {
      type: String,
      required: true,
    },
    accessToken: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: WHATSAPP_STATUS,
      default: whatsAppStatus.ACTIVE,
    },
    notification: {
      type: String,
      enum: NOTIFICATION_OPTIONS,
      default: notifications.NO_NOTIFICATION,
    },
  },
  {
    ...getMongooseSchemaOptions<IWhatsAppSchema>(),
    collection: "whatsapp",
  }
);

whatsAppSchema.index({ business: 1 });
whatsAppSchema.index({ phoneNumberId: 1 });
whatsAppSchema.index({ business: 1, phoneNumberId: 1 }); //optional compound index

export default whatsAppSchema; //export schema (model created dynamically per tenant)
