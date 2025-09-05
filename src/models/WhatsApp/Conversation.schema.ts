import { conversationOrigin, ConversationOrigin } from "@/lib/common.lib";
import { HydratedDocument, Schema, Types } from "mongoose";
import { getMongooseSchemaOptions } from "@/models/services/schemaOptions";

const { ObjectId } = Schema.Types;

const CONVERSATION_ORIGIN_ARRAY = Object.values(conversationOrigin);

export interface IWhatsAppConversation extends Document {
  business: Types.ObjectId;
  user: Types.ObjectId;
  conversationId: string; //Meta conversation ID
  origin: ConversationOrigin;
  expirationTimestamp: Date;

  createdAt: Date;
  updatedAt: Date;
}

export type IWhatsAppConversationDoc = HydratedDocument<IWhatsAppConversation>;

/**
 * Conversation Schema
 * Represents a 24h billing/session window.
 */
const whatsAppConversationSchema = new Schema<IWhatsAppConversation>(
  {
    business: { type: ObjectId, required: true }, //tenant isolation

    user: { type: ObjectId, required: true },

    conversationId: { type: String, required: true }, //Meta conversation ID
    origin: {
      type: String,
      enum: CONVERSATION_ORIGIN_ARRAY,
    },
    expirationTimestamp: { type: Date, required: true },

    createdAt: { type: Date, default: Date.now },
  },
  { 
    ...getMongooseSchemaOptions<IWhatsAppConversation>(),
    collection: 'whatsapp_conversation'
   }
);

// Indexes
whatsAppConversationSchema.index({ business: 1, user: 1, expirationTimestamp: -1 });
whatsAppConversationSchema.index({ business: 1, conversationId: 1 });

export default whatsAppConversationSchema;
