/**
 * Email configuration interface.
 */
export interface EmailConfig {
    /** Directory where email templates are stored */
    templateDir: string;
    /** File extension for email templates */
    templateExt: string;
    /** API key for Resend service */
    resendApiKey: string;
    /** Default sender email address */
    defaultFrom: string;
    /** Default sender name */
    defaultFromName: string;
    /** Whether to cache compiled templates */
    templateCache: boolean;
    /** Email used to register resend - This app use this in test or development mode */
    resendRegisteredEmail?: string;
  }
  
  /**
   * Options for sending an email.
   */
  export interface EmailOptions {
    /** Recipient email address(es) */
    to: string | string[];
    /** Email subject */
    subject: string;
    /** HTML content of the email */
    html: string;
    /** Plain text version of the email */
    text?: string;
    /** Sender email address (overrides default) */
    from?: string;
    /** Sender name (overrides default) */
    fromName?: string;
    /** Reply-to email address */
    replyTo?: string;
    /** CC recipient(s) */
    cc?: string | string[];
    /** BCC recipient(s) */
    bcc?: string | string[];
    /** Email attachments */
    attachments?: Array<{
      filename?: string;
      content?: string | Buffer;
      path?: string;
    }>;
  }
  
  /**
   * Interface for email services.
   */
  export interface IEmailService {
    /**
     * Send an email.
     * @param options Email sending options
     */
    sendEmail(options: EmailOptions): Promise<void>;
  }