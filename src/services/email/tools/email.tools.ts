import { EmailOptions } from '@/types/config/EmailConfig.type';
import { AppError } from '@/utils/tools/appError';
import { emailTemplateService } from '@/services/email/templates/template.service';
import { emailQueueService } from '@/services/email/tools/queue.service';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { emailConfig } from '@/config/email/emailConfig';

const DEFAULT_EMAIL_NAME = 'welcome';
const TEMPLATE_KEY_NAME = 'templateCache';
const CLEAR_EMAIL_CACHE_REASON = {
    DEVELOPMENT: 'deployment',
    MEMORY: 'memory',
    ERROR: 'error'
}
type ClearCacheEmailReason = typeof CLEAR_EMAIL_CACHE_REASON[keyof typeof CLEAR_EMAIL_CACHE_REASON];

export interface SendMailOptions {
  to: string | string[];
  subject?: string;
  templateName?: string;
  templateData?: Record<string, unknown>;
  from?: string;
  fromName?: string;
  replyTo?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: Array<{
    filename: string;
    content: Buffer | string;
    contentType?: string;
  }>;
}

/**
 * Comprehensive email utility class providing email sending capabilities
 * with support for templates, attachments, and queue management.
 * 
 * @class EmailTools
 * 
 * @example
 * // Basic usage
 * const emailTools = new EmailTools();
 * await emailTools.sendMail({ to: 'user@example.com' });
 * 
 * @example
 * // With custom template
 * await emailTools.sendMail({
 *   to: 'user@example.com',
 *   templateName: 'password-reset',
 *   templateData: { name: 'John', resetLink: '...' }
 * });
 */
class EmailTools {
  /**
   * Sends an email with flexible options, defaulting to welcome email
   * @param {SendMailOptions} options - Email sending options
   * @returns {Promise<void>}
   * @throws {AppError} When email sending fails
   */
  async sendMail(options: SendMailOptions): Promise<void> {
    try {
      // Set defaults
      const {
        templateName = DEFAULT_EMAIL_NAME,
        templateData = {},
        subject = templateName === DEFAULT_EMAIL_NAME 
          ? 'Welcome to Our Platform!' 
          : 'Notification from Our Platform',
        ...emailOptions
      } = options;

      // Render email template
      const { html, text } = await emailTemplateService.renderTemplate(
        templateName,
        templateData
      );

      // Prepare email options for queue
      const emailJobOptions: EmailOptions = {
        ...emailOptions,
        subject,
        html,
        text,
      };

      // Add to email queue
      emailQueueService.addEmailJob(emailJobOptions);

    } catch (error) {
      if (error instanceof AppError) throw error;
      throw AppError.ServiceUnavailable('Failed to process email request');
    }
  }

  /**
   * Clears the email template cache
   * @returns {void}
   */
  clearTemplateCache(): void {
    emailTemplateService.clearCache();
  }

  
  /**
   * Clears a specific template from cache
   * @param {string} templateName - Name of template to clear
   * @description Use when updating individual templates
   */
  clearSingleTemplate(templateName: string): void {
    if (emailTemplateService[TEMPLATE_KEY_NAME]) { // Access protected cache
      emailTemplateService[TEMPLATE_KEY_NAME].delete(templateName);
    }
  }

  /**
   * Automatic cache clearing based on conditions
   * @param {'deployment'|'memory'|'error'} reason - Clearing scenario
   * @returns {boolean} Whether cache was cleared
   */
  smartClearCache(reason: ClearCacheEmailReason): boolean {
    if (!emailConfig.templateCache) return false;

    switch(reason) {
      case CLEAR_EMAIL_CACHE_REASON.DEVELOPMENT:
        this.clearTemplateCache();
        simpleLogger.info('Cleared template cache after deployment');
        return true;
        
      case CLEAR_EMAIL_CACHE_REASON.MEMORY:
        if (this.isCacheTooLarge()) {
          this.clearTemplateCache();
          simpleLogger.warn('Cleared template cache due to memory pressure');
          return true;
        }
        return false;
        
      case CLEAR_EMAIL_CACHE_REASON.ERROR:
        this.clearTemplateCache();
        simpleLogger.error('Cleared template cache after rendering error');
        return true;
        
      default:
        return false;
    }
  }

  private isCacheTooLarge(): boolean {
    // Implement memory check logic
    return emailTemplateService[TEMPLATE_KEY_NAME]?.size > 50; // Example threshold
  }

  // Additional methods can be added here for future expansion
  // Example placeholder for future methods:
  // async sendBulkEmails() {}
  // async getEmailDeliveryStatus() {}
}

export default EmailTools
export const emailTools = new EmailTools();