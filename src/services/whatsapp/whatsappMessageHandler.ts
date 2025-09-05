export class WhatsAppMessageHandler {
  constructor(
    private readonly messageProcessor: (userPhone: string, message: string) => Promise<void>,
    private readonly messageSender: (userPhone: string, message: string) => Promise<void>
  ) {}

  /**
   * Handles an incoming WhatsApp user message.
   * - Processes the message
   * - Catches errors
   * - Replies with a user-friendly WhatsApp message
   */
  public async handleIncomingWhatsAppMessage(userPhone: string, message: string): Promise<void> {
    try {
      await this.messageProcessor(userPhone, message);
    } catch (err: any) {
      console.error("❌ Error handling WhatsApp message:", err);

      const reply = this.mapErrorToReply(err);

      // Always send a friendly fallback message
      await this.messageSender(userPhone, reply);
    }
  }

  /**
   * Maps internal errors to user-friendly WhatsApp replies
   */
  private mapErrorToReply(err: any): string {
    switch (err.statusCode) {
      case 400:
        return "⚠️ Invalid request. Please check and try again.";
      case 401:
        return "🔒 You need to log in before using this service.";
      case 403:
        return "🚫 You don’t have permission to do this.";
      case 404:
        return "❓ We couldn’t find what you’re looking for.";
      case 429:
        return "⏳ Too many requests. Please wait and try again.";
      case 500:
        return "⚡ Something went wrong on our side. Please try again later.";
      default:
        return "😕 Sorry, we didn’t understand. Please try again.";
    }
  }
}
