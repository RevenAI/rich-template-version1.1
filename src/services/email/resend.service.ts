import { Resend } from 'resend';
import { EmailOptions, IEmailService } from '@/types/config/EmailConfig.type';
import { emailConfig } from '@/config/email/emailConfig';
import { AppError } from '@/utils/tools/appError';
import config, { isProdMode } from '@/config/appConfig';
import { __debug, lg } from '@/config/others/debuggingConfig';

const testMailAddress = 'onboarding@resend.dev';
const resendEmail = config.email.resendRegisteredEmail;
const allowDebugging = lg.email.resendServices;

export class ResendEmailService implements IEmailService {
  private readonly resend: Resend;
  private readonly isTestMode: boolean;

  constructor() {
    if (!emailConfig.resendApiKey) {
      throw AppError.BadRequest('Resend API key is not configured');
    }
    this.resend = new Resend(emailConfig.resendApiKey);
    this.isTestMode = !isProdMode;
  }

  async sendEmail(options: EmailOptions): Promise<void> {
    try {
      // Validate test mode restrictions
      if (this.isTestMode) {
        if (!resendEmail) {
          if (allowDebugging) __debug('Test mode restricted - Resend Registered Email Required.');
          return;
        }

        if (options.to !== resendEmail) {
          if (allowDebugging) __debug('Test mode restricted - email would only be sent to registered Resend account');
          return;
        }
      }

      const from = this.getFromAddress(options);
      const recipients = this.normalizeRecipients(options.to);
      
      if (!recipients || recipients.length === 0) {
        throw AppError.BadRequest('No valid recipients provided');
      }

      const response = await this.resend.emails.send({
        from,
        to: recipients,
        subject: options.subject,
        html: options.html,
        text: options.text,
        replyTo: options.replyTo,
        cc: options.cc ? this.normalizeRecipients(options.cc) : undefined,
        bcc: options.bcc ? this.normalizeRecipients(options.bcc) : undefined,
        attachments: options.attachments,
      });

      if (allowDebugging) {
        __debug({
          message: 'Resend API response:',
          data: {
            from,
            to: options.to,
            subject: options.subject
          }
        });
      }

      if ('error' in response && response.error) {
        throw AppError.ServiceUnavailable(response.error.message);
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      if (allowDebugging) {
        __debug({
          message: 'Resend email delivery failed:',
          error: errorMessage,
          recipient: options.to,
          stack: error instanceof Error ? error.stack : undefined
        });
      }
      
      throw AppError.ServiceUnavailable(`Email delivery failed: ${errorMessage}`);
    }
  }

  private getFromAddress(options: EmailOptions): string {
    // In test mode, always use the Resend test domain
    if (this.isTestMode) {
      return testMailAddress;
    }
    
    return options.from 
      ? `${options.fromName || emailConfig.defaultFromName} <${options.from}>`
      : `${emailConfig.defaultFromName} <${emailConfig.defaultFrom}>`;
  }

  private normalizeRecipients(recipient: string | string[]): string[] {
    return Array.isArray(recipient) ? recipient : [recipient];
  }
}