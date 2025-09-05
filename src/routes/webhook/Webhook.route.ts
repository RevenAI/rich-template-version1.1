import whatsAppWebhookController from "@/controllers/webhook/WebhookWhatsApp.controller";
import connectBusinessToDatabase from "@/middlewares/global/connectBusinessToDatabase";
import { RequestHandler, Router } from "express";

const webhookRouter = Router();

/**
 * WhatsApp Webhook Routing
 *
 * Important:
 * - Meta’s verification handshake (GET) must be reachable without tenant middleware.
 *   If blocked, the webhook setup will fail with a 403 or 404.
 *
 * - Actual webhook events (POST) — messages, statuses, conversations — must be
 *   tenant-aware, because we need to resolve the correct tenant DB models.
 *
 * Strategy:
 * - GET /api/v1/webhook/whatsapp → global, no middleware.
 * - POST /api/v1/webhook/whatsapp → tenant-aware, applies connectBusinessToDatabase middleware.
 */

// Webhook verification (global, no tenant middleware)
webhookRouter.get("/whatsapp", whatsAppWebhookController.verify);

// Webhook event handler (tenant-aware)
webhookRouter.post(
  "/whatsapp",
  connectBusinessToDatabase as RequestHandler,           // middleware resolves tenant DB connection
  whatsAppWebhookController.handleEvent
);

export default webhookRouter;
