import express from 'express'; 
import CaslAbilityMiddleware from '@/middlewares/CASL/ability.middleware';
import isAuthenticated from '@/middlewares/global/isAuthenticated';
import whatsAppController from '@/controllers/whatsapp/WhatsApp.controller';

const whatsAppRouter = express.Router();

// Middleware to ensure authentication and attach user abilities
whatsAppRouter.use(isAuthenticated);
whatsAppRouter.use(CaslAbilityMiddleware.attachAbility());

// =======================
// WHATSAPP CONFIG ROUTES
// =======================

/**
 * @route POST /api/v1/whatsapp/config
 * @description Create new WhatsApp Business configuration
 */
whatsAppRouter.post(
  '/config',
  whatsAppController.createWhatsAppForBusiness
);

/**
 * @route PUT /api/v1/whatsapp/config/:id
 * @description Update existing WhatsApp configuration
 */
whatsAppRouter.put(
  '/config/:id',
  whatsAppController.updateBusinessWhatsApp
);

/**
 * @route GET /api/v1/whatsapp/config
 * @description Get all WhatsApp configurations (paginated)
 */
whatsAppRouter.get(
  '/config',
  whatsAppController.getAllBusinessWhatsApp
);

/**
 * @route GET /api/v1/whatsapp/config/:id
 * @description Get single WhatsApp configuration by ID
 */
whatsAppRouter.get(
  '/config/:id',
  whatsAppController.getOneBusinessWhatsApp
);

/**
 * @route DELETE /api/v1/whatsapp/config/:id
 * @description Delete WhatsApp configuration by ID
 */
whatsAppRouter.delete(
  '/config/:id',
  whatsAppController.deleteBusinessWhatsApp
);

export default whatsAppRouter;