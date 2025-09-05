
# Application Email Services

This document provides a comprehensive overview of the email services within the application. These services are designed to handle email sending efficiently, reliably, and with robust templating capabilities, leveraging **Resend** for delivery and **BullMQ** for asynchronous processing and retries.

The email service ecosystem consists of three primary components:

1.  **`ResendEmailService`**: Handles the direct integration with the Resend API for sending emails.
2.  **`EmailTemplateService`**: Manages the compilation and rendering of dynamic MJML and Handlebars email templates.
3.  **`EmailQueueService`**: Provides an asynchronous queueing mechanism for email sending, ensuring reliability with retry logic.

-----

## 1\. `ResendEmailService`

The `ResendEmailService` is the core component responsible for interfacing with the [Resend](https://resend.com/) email API to dispatch emails. It encapsulates the logic for sending emails, handling sender addresses, and managing test mode behaviors.

### Key Features

  * **Resend API Integration**: Direct integration with the Resend platform for reliable email delivery.
  * **Production vs. Test Mode**: Automatically adjusts behavior based on the application's environment. In test mode, email sending is restricted to a pre-configured registered Resend email address to prevent accidental sends to real users.
  * **Recipient Normalization**: Ensures that `to`, `cc`, and `bcc` recipients are always processed as arrays of email addresses.
  * **Flexible From Address**: Allows specifying a custom `from` address and name for each email, falling back to a default configured address if not provided.
  * **Robust Error Handling**: Catches and re-throws specific `AppError` instances for better error management and debugging.
  * **Debugging Support**: Integrates with a debugging configuration (`lg.email.resendServices`) to log detailed information about email sending attempts and responses.

### Dependencies

  * `resend`: The official Resend Node.js SDK.
  * `@/types/config/EmailConfig.type`: Defines the `EmailOptions` and `IEmailService` interfaces.
  * `@/config/email/emailConfig`: Contains application-wide email configurations, including the Resend API key and default sender details.
  * `@/utils/tools/appError`: Custom error class for standardized application errors.
  * `@/config/appConfig`: Provides environment-specific configurations (e.g., `isProdMode`).
  * `@/config/others/debuggingConfig`: Manages debugging flags and utilities.

### Configuration

The `ResendEmailService` relies on the following configurations from `@/config/email/emailConfig` and `@/config/appConfig`:

  * **`emailConfig.resendApiKey`**: Your API key obtained from Resend. **This is mandatory for the service to initialize.**
  * **`config.email.resendRegisteredEmail`**: In test mode, emails will only be sent to this specific email address. This prevents unintended emails from being sent during development.
  * **`emailConfig.defaultFromName`**: The default name to use in the "From" header if not specified in `EmailOptions`.
  * **`emailConfig.defaultFrom`**: The default email address to use in the "From" header if not specified in `EmailOptions`.
  * **`lg.email.resendServices`**: A boolean flag from `debuggingConfig` that enables detailed debugging logs for the Resend service.

### Usage

The `ResendEmailService` implements the `IEmailService` interface, providing a `sendEmail` method. It's typically accessed via a singleton instance.

```typescript
// Located at: src/services/email/resend.service.ts
import { Resend } from 'resend';
import { EmailOptions, IEmailService } from '@/types/config/EmailConfig.type';
// ... other imports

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
    // ... validation and sending logic
  }

  // ... private helper methods
}

// Singleton instance
export const resendEmailService = new ResendEmailService();

// Located at: src/services/email/index.ts (simplified for example)
import { ResendEmailService } from '@/services/email/resend.service';
import { IEmailService } from '@/types/config/EmailConfig.type';

let emailService: IEmailService;

export function getEmailService(): IEmailService {
  if (!emailService) {
    emailService = new ResendEmailService();
  }
  return emailService;
}

// Example usage (typically from within the EmailQueueService or other services)
import { getEmailService } from '@/services/email';

const emailService = getEmailService();

async function sendWelcomeEmail(userEmail: string, userName: string) {
  try {
    await emailService.sendEmail({
      to: userEmail,
      subject: 'Welcome to Our App!',
      html: `<p>Hello ${userName}, welcome aboard!</p>`,
      from: 'noreply@yourdomain.com', // Optional, will use default if not provided
      fromName: 'Your App Team' // Optional
    });
    console.log('Welcome email sent successfully!');
  } catch (error) {
    console.error('Failed to send welcome email:', error);
  }
}
```

### Error Handling

The `sendEmail` method is wrapped in a `try-catch` block to handle potential issues during email delivery.

  * **`AppError.BadRequest('Resend API key is not configured')`**: Thrown during construction if the `resendApiKey` is missing.
  * **`AppError.BadRequest('No valid recipients provided')`**: Thrown if the `to` field is empty or invalid after normalization.
  * **`AppError.ServiceUnavailable(response.error.message)`**: Thrown if the Resend API returns an error.
  * **`AppError.ServiceUnavailable('Email delivery failed: ${errorMessage}')`**: A generic error thrown for any other unexpected issues during the sending process.

In test mode, if `resendRegisteredEmail` is not configured or the `options.to` does not match it, the function will simply log a debug message and return, preventing the email from being sent.

-----

## 2\. `EmailTemplateService`

The `EmailTemplateService` is responsible for compiling and rendering dynamic email templates written in **MJML** and powered by **Handlebars.js**. This allows for the creation of responsive and highly customizable email content.

### Key Features

  * **MJML to HTML Conversion**: Automatically converts MJML (Mailjet Markup Language) into responsive HTML, ensuring emails look great across various clients and devices.
  * **Handlebars Templating**: Supports Handlebars for injecting dynamic data into email templates, making them reusable and personalized.
  * **Template Caching**: Implements an in-memory cache for compiled Handlebars templates to improve performance by avoiding re-compilation on subsequent renders of the same template.
  * **Strict Validation**: Uses `mjml`'s `validationLevel: 'strict'` to help identify and warn about potential issues in MJML markup.
  * **Path Resolution**: Utilizes `getEmailTemplatePath` to correctly locate template files.

### Dependencies

  * `fs/promises`: For asynchronously reading template files.
  * `mjml`: The MJML compiler.
  * `handlebars`: The Handlebars templating engine.
  * `@/utils/helpers/simpleLogger`: For logging debug and warning messages.
  * `@/utils/tools/appError`: Custom error class.
  * `../tools/path.service`: Provides `getEmailTemplatePath` for locating templates.
  * `@/config/email/emailConfig`: Contains email-related configurations, including `templateCache` flag.

### Configuration

  * **`emailConfig.templateCache`**: A boolean flag that determines whether compiled templates should be cached in memory. Set to `true` for production environments to enhance performance.

### Usage

The `EmailTemplateService` exposes `renderTemplate` for generating HTML emails and `clearCache` for development purposes.

```typescript
// Located at: src/services/email/template.service.ts
import { readFile } from 'fs/promises';
import mjml2html from 'mjml';
import handlebars from 'handlebars';
// ... other imports

export interface TemplateData {
  [key: string]: unknown;
}

export class EmailTemplateService {
  private readonly templateCache = new Map<string, handlebars.TemplateDelegate>();

  async renderTemplate(templateName: string, data: TemplateData): Promise<string> {
    // ... template loading, caching, rendering, and MJML conversion logic
  }

  clearCache(): void {
    this.templateCache.clear();
    simpleLogger.debug('[EmailTemplateService] Template cache cleared');
  }
}

// Singleton instance
export const emailTemplateService = new EmailTemplateService();

// Example usage
import { emailTemplateService } from '@/services/email/template.service';

async function generatePasswordResetEmail(userName: string, resetLink: string): Promise<string> {
  try {
    const htmlContent = await emailTemplateService.renderTemplate('password-reset', {
      userName: userName,
      resetLink: resetLink,
      // ... any other data required by your template
    });
    return htmlContent;
  } catch (error) {
    console.error('Failed to render password reset email template:', error);
    throw error;
  }
}

// In development, you might clear the cache after template changes
// emailTemplateService.clearCache();
```

### Error Handling

  * **`AppError.ServiceUnavailable('Email template rendering failed for "${templateName}"')`**: Thrown if there's an issue reading the template file, compiling it, or converting MJML to HTML. Warnings from MJML conversion (e.g., non-strict validation issues) are logged but do not necessarily throw an error.

-----

## 3\. `EmailQueueService`

The `EmailQueueService` provides an asynchronous and resilient mechanism for sending emails using [BullMQ](https://docs.bullmq.io/). By offloading email sending to a queue, the application's main thread remains unblocked, improving responsiveness, and ensuring that emails are eventually sent even if the primary email service (Resend) experiences temporary issues.

### Key Features

  * **Asynchronous Processing**: Emails are added to a queue and processed in the background, preventing blocking operations on the main application thread.
  * **Retry Mechanism**: Configured with automatic retries using an exponential backoff strategy, ensuring that transient failures (e.g., network issues, API rate limits) do not result in lost emails.
  * **Redis-backed Queue**: Uses Redis as the message broker for the queue, providing persistence and scalability.
  * **Event Handling**: Logs events for job completion and failure, providing visibility into the email sending process.
  * **Graceful Shutdown**: Provides a `close` method to gracefully shut down the queue, ensuring all pending jobs are processed or handled correctly.

### Dependencies

  * `bull`: The BullMQ library for robust job queues.
  * `@/types/config/EmailConfig.type`: Defines the `EmailOptions` interface.
  * `../index`: Provides `getEmailService` to get the `ResendEmailService` instance for actual sending.
  * `@/utils/helpers/simpleLogger`: For logging queue events and errors.
  * `@/config/memory/getRedisURL`: Utility to retrieve the Redis connection URL.

### Configuration

  * **Redis URL**: The queue connects to Redis using the URL provided by `getRedisUrl()` (or `redis://localhost:6379` as a fallback).
  * **`DEFAULT_RETRY_ATTEMPTS`**: The number of times a failed email job will be retried (default: 3).
  * **`DEFAULT_BACKOFF_DELAY`**: The initial delay in milliseconds for exponential backoff between retries (default: 1000ms).
  * **`removeOnComplete`**: Jobs are removed from the queue upon successful completion (set to `true`).
  * **`removeOnFail`**: Failed jobs are kept in the queue (set to `false`) to allow for inspection and manual intervention if needed.

### Usage

Emails are added to the queue using the `addEmailJob` method. The queue automatically processes these jobs in the background.

```typescript
// Located at: src/services/email/queue.service.ts
import Queue from 'bull';
import { EmailOptions } from '@/types/config/EmailConfig.type';
import { getEmailService } from '../index';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { getRedisUrl } from '@/config/memory/getRedisURL';

interface EmailJobData {
  options: EmailOptions;
  attempts?: number;
}

const redisUrl = getRedisUrl();
const DEFAULT_RETRY_ATTEMPTS = 3;
const DEFAULT_BACKOFF_DELAY = 1000; // 1 second

const emailQueue = new Queue<EmailJobData>('email', redisUrl || 'redis://localhost:6379');

// Process jobs
emailQueue.process(async (job) => {
  try {
    const emailService = getEmailService(); // Gets the ResendEmailService instance
    await emailService.sendEmail(job.data.options);
  } catch (error) {
    simpleLogger.error('Email job processing failed:', {
      error: error instanceof Error ? error.message : error,
      jobId: job.id,
    });
    throw error; // This re-throws to Bull, triggering retry if configured
  }
});

// ... event handlers (completed, failed)

export const emailQueueService = {
  addEmailJob(options: EmailOptions, delay?: number): void {
    emailQueue.add({
      options,
      attempts: DEFAULT_RETRY_ATTEMPTS,
    }, {
      delay, // Optional delay before processing
      backoff: {
        type: 'exponential',
        delay: DEFAULT_BACKOFF_DELAY,
      },
      removeOnComplete: true,
      removeOnFail: false,
    });
  },

  async close(): Promise<void> {
    await emailQueue.close();
  },
};

// Example usage from an application service or controller
import { emailQueueService } from '@/services/email/queue.service';
import { emailTemplateService } from '@/services/email/template.service';

async function sendOrderConfirmation(userEmail: string, orderDetails: any) {
  try {
    const emailHtml = await emailTemplateService.renderTemplate('order-confirmation', {
      userName: orderDetails.customerName,
      orderId: orderDetails.id,
      // ... more order details
    });

    emailQueueService.addEmailJob({
      to: userEmail,
      subject: `Order Confirmation #${orderDetails.id}`,
      html: emailHtml,
      from: 'orders@yourdomain.com',
      fromName: 'Your Store Orders'
    });
    console.log('Order confirmation email job added to queue.');
  } catch (error) {
    console.error('Failed to add order confirmation email to queue:', error);
  }
}

// Ensure to call emailQueueService.close() when your application shuts down
// For Express, this might be in your server shutdown logic:
// process.on('SIGTERM', async () => { await emailQueueService.close(); });
// process.on('SIGINT', async () => { await emailQueueService.close(); });
```

### Error Handling

The `emailQueueService` handles errors at the job processing level:

  * If `emailService.sendEmail` throws an error, it's caught, logged by `simpleLogger.error`, and then re-thrown. This re-throwing is crucial as it signals to BullMQ that the job failed, triggering the configured retry mechanism.
  * The `emailQueue.on('failed', ...)` event listener logs details about failed jobs, including the recipient, error message, job ID, and attempts made.

-----

## Overall Email Sending Flow

The typical flow for sending an email in this application is as follows:

1.  **Template Rendering**: An application service calls `emailTemplateService.renderTemplate()` with a template name and dynamic data. This generates the final HTML content for the email.
2.  **Queueing**: The application service then calls `emailQueueService.addEmailJob()` with the recipient details, subject, and the rendered HTML content. This adds the email sending task to the BullMQ queue.
3.  **Asynchronous Processing**: In the background, the `emailQueue.process` worker picks up the job.
4.  **Email Dispatch**: The worker calls `getEmailService().sendEmail()` (which resolves to `resendEmailService.sendEmail()`) to actually send the email via the Resend API.
5.  **Status and Retries**:
      * If sending is successful, the job is marked as `completed`, and a success log is recorded.
      * If sending fails, the error is logged, and BullMQ attempts to retry the job based on the configured `attempts` and `backoff` strategy. If all retries fail, the job is marked as `failed`, and a final error log is recorded.

This architecture ensures that email sending is non-blocking, resilient to transient failures, and provides a clear separation of concerns between content generation, delivery, and asynchronous processing.