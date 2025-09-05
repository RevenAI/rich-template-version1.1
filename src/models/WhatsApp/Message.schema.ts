import { Schema, HydratedDocument } from "mongoose";
import { getMongooseSchemaOptions } from "@/models/services/schemaOptions";

const { ObjectId } = Schema.Types;
import { Document, Types } from "mongoose";
import {
  MESSAGE_TYPES,
  MessageType,
  MESSAGE_DIRECTIONS,
  MessageDirection,
  MESSAGE_STATUS,
  MessageStatus,
} from '@/lib/common.lib';

export interface IWhatsAppMessage extends Document {
  business: Types.ObjectId;
  user: Types.ObjectId; // reference to the user (can populate later)
  conversation?: Types.ObjectId; // optional in case a message arrives before conversation persistence

  messageId: string; // Meta's wamid

  direction: MessageDirection; // "inbound" | "outbound"
  type: MessageType;           // "text" | "image" | ...
  body: any;                   // flexible payload (could narrow with a union later)

  status: MessageStatus;       // "sent" | "delivered" | "read" | "failed"

  timestamp: Date; // Meta-provided timestamp

  createdAt: Date;
  updatedAt: Date;
}

export type IWhatsAppMessageDoc = HydratedDocument<IWhatsAppMessage>;

/**
 * Message Schema
 * Stores actual inbound/outbound messages tied to conversations.
 */
const whatsAppMessageSchema = new Schema<IWhatsAppMessage>(
  {
    business: { type: ObjectId, required: true },
    user: { type: ObjectId, required: true },
    conversation: { type: ObjectId, ref: "WhatsAppConversation" },

    // Meta's message id (wamid)
    messageId: { type: String, required: true },

    direction: {
      type: String,
      enum: Object.values(MESSAGE_DIRECTIONS),
      required: true,
    },
    type: {
      type: String,
      enum: Object.values(MESSAGE_TYPES),
      required: true,
    },
    body: { type: Schema.Types.Mixed }, // flexible payload (text body, template name, media url, etc.)

    status: {
      type: String,
      enum: Object.values(MESSAGE_STATUS),
      default: "sent",
    },

    timestamp: { type: Date, required: true }, // message timestamp from Meta
  },
  { 
      ...getMongooseSchemaOptions<IWhatsAppMessage>(),
      collection: 'whatsapp_message'
   }
);

// Indexes
whatsAppMessageSchema.index({ business: 1, user: 1, timestamp: -1 });
whatsAppMessageSchema.index({ business: 1, conversation: 1 });
whatsAppMessageSchema.index({ business: 1, messageId: 1 });

export default whatsAppMessageSchema;
