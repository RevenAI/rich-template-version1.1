import { Request, Response } from "express";
import { WhatsAppDoc } from "@/models/WhatsApp/WhatsApp.schema";
import { Types } from "mongoose";

interface ConversationState {
  step: number;
  data: Record<string, any>;
}

class WhatsAppTestingBotChatSimulation {
  private conversations: Map<string, ConversationState>;
  private whatsAppConfig?: WhatsAppDoc;

  constructor() {
    this.conversations = new Map();
  }

  /**
   * Simple conversation flow simulator
   * @param from User's phone number
   * @param message Incoming message
   * @returns Response message
   */
  private handleConversation = (from: string, message: string): string => {
    const normalizedMsg = message.toLowerCase().trim();
    const state = this.conversations.get(from) || { step: 0, data: {} };

    switch (state.step) {
      case 0: // Initial state
        if (normalizedMsg === 'hi' || normalizedMsg === 'hello') {
          state.step = 1;
          this.conversations.set(from, state);
          return "Hello! Welcome to our service. What can I help you with today?\n1. Account\n2. Support\n3. Orders";
        }
        return "Please start by saying 'Hi'";

      case 1: // Main menu
        if (normalizedMsg === '1') {
          state.step = 2;
          this.conversations.set(from, state);
          return "Account options:\n1. Check balance\n2. Update profile\n3. Back";
        } else if (normalizedMsg === '2') {
          return "Support is available Mon-Fri 9-5. Please describe your issue.";
        } else if (normalizedMsg === '3') {
          state.step = 3;
          this.conversations.set(from, state);
          return "Your recent orders:\n1. Order #1234 (Pending)\n2. Order #5678 (Delivered)\n3. Back";
        }
        return "Please select a valid option (1, 2, or 3)"; 

      case 2: // Account submenu
        if (normalizedMsg === '1') {
          return `Your balance is $${Math.random() * 100}.00`;
        } else if (normalizedMsg === '3') {
          state.step = 1;
          this.conversations.set(from, state);
          return "Main menu:\n1. Account\n2. Support\n3. Orders";
        }
        return "Account option not recognized";

      case 3: // Orders submenu
        if (normalizedMsg === '3') {
          state.step = 1;
          this.conversations.set(from, state);
          return "Main menu:\n1. Account\n2. Support\n3. Orders";
        }
        return "Order details not available in simulation";

      default:
        this.conversations.delete(from);
        return "Session reset. Please start over with 'Hi'";
    }
  }

  /**
   * Simulate incoming webhook message and generate response
   */
  public simulateChat = async (req: Request, res: Response): Promise<void> => {
    const { from, message } = req.body;

    if (!from || !message) {
        res.status(400).json({ error: "Missing from or message" });
        return; 
    }

    try {
      const response = this.handleConversation(from, message);
      const simulatedResponse = this.createMessagePayload(from, response);

      res.json(simulatedResponse);
    } catch (error) {
      res.status(500).json({ error: "Simulation failed" });
    }
  }

  /**
   * Create WhatsApp API formatted message payload
   */
  private createMessagePayload = (to: string, text: string): object => {
    return {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { body: text }
    };
  }

  /**
   * Simulate incoming message webhook payload
   */
  public createIncomingMessage = (from: string, text: string): object => {
    return {
      object: "whatsapp_business_account",
      entry: [{
        id: new Types.ObjectId().toString(),
        changes: [{
          value: {
            messaging_product: "whatsapp",
            metadata: {
              display_phone_number: from,
              phone_number_id: this.whatsAppConfig?.phoneNumberId,
            },
            contacts: [{
              profile: { name: "Test User" },
              wa_id: from,
            }],
            messages: [{
              from,
              id: new Types.ObjectId().toString(),
              timestamp: Math.floor(Date.now() / 1000),
              text: { body: text },
              type: "text",
            }],
          },
          field: "messages",
        }],
      }],
    };
  }

  /**
   * Reset conversation for a user
   */
  public resetConversation = (phoneNumber: string): void => {
    this.conversations.delete(phoneNumber);
  }
}

export default new WhatsAppTestingBotChatSimulation();