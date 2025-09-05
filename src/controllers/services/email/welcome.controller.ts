import { Request, Response } from 'express';
import { AppError } from '@/utils/tools/appError';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import BaseController from '@/controllers/base/Base.controller';
import { ModelNames } from '@/models/dbModels';

/**
 * Interface representing the request payload for sending a welcome email.
 */
interface WelcomeEmailData {
  name: string;
  email: string;
  verifyUrl?: string;
}

/**
 * Sends a welcome email using Pug templates and email queue service.
 *
 * @route POST /api/v1/test/send-welcome-email
 * @example
 * // POST Body
 * {
 *   "name": "Jane Doe",
 *   "email": "jane@example.com",
 *   "verifyUrl": "https://yourdomain.com/verify?token=abc123"
 * }
 *
 * @returns {202 Accepted} Email job was successfully queued.
 * @returns {400 Bad Request} If required fields are missing.
 * @returns {500 Internal Server Error} On server error.
 */
export const sendWelcomeEmail = async (req: Request, res: Response) => {
  const controller = new BaseController(ModelNames.BUSINESS);

  try {
    const { name, email, verifyUrl } = req.body as WelcomeEmailData;

    simpleLogger.debug('[WelcomeEmail] Raw request body', req.body);

    if (!name || !email) {
      throw AppError.BadRequest('Name and email are required');
    }

    const subject = `Welcome to PiCliq, ${name}!`;
    const templateData = { name, verifyUrl };

    // Optional: render template separately for debugging
    // const { html, text } = await emailTemplateService.renderTemplate('welcome', templateData);

    const sendOptions = {
      to: email,
      subject,
      templateName: 'welcome',
      templateData,
    };

    simpleLogger.debug('[WelcomeEmail] Calling BaseController._sendMail with', sendOptions);

    await controller._sendMail(sendOptions);

    simpleLogger.info('[WelcomeEmail] Welcome email successfully queued', { to: email });

    res.status(202).json({
      success: true,
      message: 'Welcome email queued for sending',
    });
  } catch (error: any) {
    simpleLogger.error('[WelcomeEmail] Failed to send welcome email', {
      message: error?.message,
      stack: error?.stack,
    });

    const statusCode = error instanceof AppError ? error.statusCode : 500;

    res.status(statusCode).json({
      success: false,
      message: error instanceof AppError ? error.message : 'Internal server error',
    });
  }
};




//FIRST VERSION - DIRECT USE OF EMAIL TOOLS WITHOUT THE _sendMail() helper.
/*
import { Request, Response } from 'express';
import { AppError } from '@/utils/tools/appError';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { emailTemplateService } from '@/services/email/templates/template.service';
import { emailQueueService } from '@/services/email/tools/queue.service';


interface WelcomeEmailData {
  name: string;
  email: string;
  verifyUrl?: string;
}


export const sendWelcomeEmail = async (req: Request, res: Response) => {
  try {
    const { name, email, verifyUrl } = req.body as WelcomeEmailData;

    simpleLogger.debug('[WelcomeEmail] Raw req.body', req.body);

    simpleLogger.info('[WelcomeEmail] Received request payload', {
      name,
      email,
      verifyUrl,
    });

    // Validate input
    if (!name || !email) {
      simpleLogger.warn('[WelcomeEmail] Missing name or email');
      throw AppError.BadRequest('Name and email are required');
    }

    // Prepare template data
    const templateData = {
      name,
      verifyUrl,
      subject: `Welcome to PiCliq, ${name}!`,
    };

    simpleLogger.debug('[WelcomeEmail] Rendering email template with data', templateData);

    // Render email template (returns both html and text)
    const { html, text } = await emailTemplateService.renderTemplate('welcome', templateData);

    simpleLogger.debug('[WelcomeEmail] Template rendered successfully', {
      htmlLength: html?.length,
      textLength: text?.length,
    });

    // Add to email queue
    const jobPayload = {
      to: email,
      subject: templateData.subject,
      html,
      text: text || `Welcome to PiCliq, ${name}!${verifyUrl ? `\n\nPlease verify your email: ${verifyUrl}` : ''}`,
    };

    simpleLogger.debug('[WelcomeEmail] Adding email job to queue', jobPayload);

    await emailQueueService.addEmailJob(jobPayload);

    simpleLogger.info('[WelcomeEmail] Email job successfully queued', { to: email });

    res.status(202).json({
      success: true,
      message: 'Welcome email queued for sending',
    });
  } catch (error: any) {
    simpleLogger.error('[WelcomeEmail] Failed to send welcome email', {
      error: error?.message || error,
      stack: error?.stack,
    });

    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    } else {
      res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
};
*/

