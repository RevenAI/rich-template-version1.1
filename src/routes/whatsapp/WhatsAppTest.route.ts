import express from 'express';
import { Request, Response, NextFunction } from 'express';
import CaslAbilityMiddleware from '@/middlewares/CASL/ability.middleware';
import isAuthenticated from '@/middlewares/global/isAuthenticated';
import WhatsAppTestingBot from '@/controllers/whatsapp/test/WhatsAppTest.controller';
import WhatsAppTestingBotChatSimulation from '@/controllers/whatsapp/test/WhatsAppTestingBotChatSimulation.controller';

const whatsAppTestingRouter = express.Router();
const chatSimulator = WhatsAppTestingBotChatSimulation;

// Middleware to ensure authentication and attach user abilities
whatsAppTestingRouter.use(isAuthenticated);
whatsAppTestingRouter.use(CaslAbilityMiddleware.attachAbility());

// =============================================
// WHATSAPP API TESTING ROUTES (WhatsAppTestingBot)
// =============================================

/**
 * @route POST /api/v1/whatsapp/test/send-message
 * @description Send test WhatsApp message
 */
whatsAppTestingRouter.post(
  '/send-message',
  (req: Request, res: Response, next: NextFunction) => 
    WhatsAppTestingBot.sendTestMessage(req, res, next)
);

/**
 * @route GET /api/v1/whatsapp/test/verify-webhook
 * @description Verify webhook setup
 */
whatsAppTestingRouter.get(
  '/verify-webhook',
  (req: Request, res: Response, next: NextFunction) => 
    WhatsAppTestingBot.verifyWebhookSetup(req, res, next)
);

/**
 * @route POST /api/v1/whatsapp/test/send-template
 * @description Send template message
 */
whatsAppTestingRouter.post(
  '/send-template',
  (req: Request, res: Response, next: NextFunction) => 
    WhatsAppTestingBot.sendTemplateMessage(req, res, next)
);

/**
 * @route POST /api/v1/whatsapp/test/upload-media
 * @description Test media upload
 */
whatsAppTestingRouter.post(
  '/upload-media',
  (req: Request, res: Response, next: NextFunction) => 
    WhatsAppTestingBot.testMediaUpload(req, res, next)
);

/**
 * @route GET /api/v1/whatsapp/test/message-status/:messageId
 * @description Check message delivery status
 */
whatsAppTestingRouter.get(
  '/message-status/:messageId',
  (req: Request, res: Response, next: NextFunction) => 
    WhatsAppTestingBot.checkMessageStatus(req, res, next)
);

/**
 * @route GET /api/v1/whatsapp/test/business-profile
 * @description Get business profile
 */
whatsAppTestingRouter.get(
  '/business-profile',
  (req: Request, res: Response, next: NextFunction) => 
    WhatsAppTestingBot.getBusinessProfile(req, res, next)
);

/**
 * @route POST /api/v1/whatsapp/test/send-interactive
 * @description Send interactive message
 */
whatsAppTestingRouter.post(
  '/send-interactive',
  (req: Request, res: Response, next: NextFunction) => 
    WhatsAppTestingBot.sendInteractiveMessage(req, res, next)
);

// =============================================
// CHAT SIMULATION ROUTES (WhatsAppTestingBotChatSimulation)
// =============================================

/**
 * @route POST /api/v1/whatsapp/test/simulate-chat
 * @description Simulate a WhatsApp chat conversation
 * @body {string} from - Sender phone number
 * @body {string} message - Message content
 */
whatsAppTestingRouter.post(
  '/simulate-chat',
  (req: Request, res: Response) => 
    chatSimulator.simulateChat(req, res)
);

/**
 * @route GET /api/v1/whatsapp/test/generate-incoming-message
 * @description Generate a simulated incoming WhatsApp message payload
 * @query {string} from - Sender phone number
 * @query {string} message - Message content
 */
whatsAppTestingRouter.get(
  '/generate-incoming-message',
  (req: Request, res: Response) => {
    const { from, message } = req.query;
    if (!from || !message) {
      return res.status(400).json({ error: "Missing from or message parameters" });
    }
    const payload = chatSimulator.createIncomingMessage(from as string, message as string);
    res.json(payload);
  }
);

/**
 * @route DELETE /api/v1/whatsapp/test/reset-conversation/:phoneNumber
 * @description Reset conversation state for a specific phone number
 * @param {string} phoneNumber - Phone number to reset
 */
whatsAppTestingRouter.delete(
  '/reset-conversation/:phoneNumber',
  (req: Request, res: Response) => {
    const { phoneNumber } = req.params;
    chatSimulator.resetConversation(phoneNumber);
    res.json({ 
      status: 'success',
      message: `Conversation reset for ${phoneNumber}`
    });
  }
);

export default whatsAppTestingRouter;