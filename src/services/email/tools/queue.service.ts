import Queue from 'bull';
import { EmailOptions } from '@/types/config/EmailConfig.type';
import { getEmailService } from '@/services/email/index';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { getRedisUrl } from '@/config/memory/getRedisURL';

/**
 * Represents the payload structure for an email job.
 */
interface EmailJobData {
  /** Email options to be passed to the email service */
  options: EmailOptions;
  /** Optional number of retry attempts allowed */
  attempts?: number;
}

const redisUrl = getRedisUrl();
const DEFAULT_RETRY_ATTEMPTS = 3;
const DEFAULT_BACKOFF_DELAY = 1000; // 1 second

/**
 * A Bull queue dedicated to handling outbound email jobs.
 *
 * It supports retry, exponential backoff, and logging.
 * Jobs are added using `emailQueueService.addEmailJob`.
 */
const emailQueue = new Queue<EmailJobData>('email', redisUrl || 'redis://localhost:6379');

/**
 * Email job processor.
 * Uses the current email service instance to send emails.
 */
emailQueue.process(async (job) => { 
  try {
    const emailService = getEmailService();
    await emailService.sendEmail(job.data.options);
  } catch (error) {
    simpleLogger.error('Email job processing failed:', {
      error: error instanceof Error ? error.message : error,
      jobId: job.id,
    });
    throw error; // Retry will be triggered based on job options
  }
});

/**
 * Event listener for successful email delivery.
 */
emailQueue.on('completed', (job) => {
  simpleLogger.info('Email sent successfully', {
    recipient: job.data.options.to,
    jobId: job.id,
  });
});

/**
 * Event listener for failed email delivery.
 */
emailQueue.on('failed', (job, err) => {
  simpleLogger.error('Email delivery failed', {
    recipient: job?.data?.options?.to,
    error: err.message,
    jobId: job?.id,
    attemptsMade: job?.attemptsMade,
  });
});

/**
 * Service for interacting with the email queue.
 */
export const emailQueueService = {
  /**
   * Add an email job to the queue for asynchronous sending.
   *
   * @param {EmailOptions} options - Email configuration (to, subject, body, etc.)
   * @param {number} [delay] - Optional delay (in ms) before job is processed
   *
   * @example
   * emailQueueService.addEmailJob({
   *   to: 'user@example.com',
   *   subject: 'Welcome!',
   *   html: '<p>Hello!</p>',
   *   text: 'Hello!'
   * });
   */
  addEmailJob(options: EmailOptions, delay?: number): void {
    emailQueue.add({
      options,
      attempts: DEFAULT_RETRY_ATTEMPTS,
    }, {
      delay,
      backoff: {
        type: 'exponential',
        delay: DEFAULT_BACKOFF_DELAY,
      },
      removeOnComplete: true,
      removeOnFail: false,
    });
  },

  /**
   * Gracefully shuts down the queue connection and workers.
   * Should be called on application termination.
   *
   * @example
   * await emailQueueService.close();
   */
  async close(): Promise<void> {
    await emailQueue.close();
  },
};
