import { readFile } from 'fs/promises';
import pug from 'pug';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { AppError } from '@/utils/tools/appError';
import { getEmailTemplatePath } from '../tools/path.service';
import { emailConfig } from '@/config/email/emailConfig';
import config from '@/config/appConfig'; 
import path from 'path';

/**
 * Arbitrary key-value structure passed to email templates.
 * Every key corresponds to a variable available in the Pug template.
 */
export interface TemplateData {
  [key: string]: unknown;
}

export const extraConfigData = {
  appName: config.connection.appName,
  logoUrl: config.connection.logoUrl,
}

/**
 * Service responsible for rendering email templates using Pug.
 *
 * Supports template caching for performance and injects shared config values
 * like `appName` and `logoUrl` into every template render.
 *
 * Templates are stored in the filesystem and resolved using the `getEmailTemplatePath` utility.
 */
export class EmailTemplateService {
  /** In-memory template cache, keyed by template name */
  private readonly templateCache = new Map<string, pug.compileTemplate>();

   /**
   * Renders the specified Pug email template to HTML and plain text.
   *
   * Automatically injects extra config values:
   * - `appName` from your app config
   * - `logoUrl` for branding
   * - `year` for footer use
   *
   * @param {string} templateName - Name of the Pug template (without extension)
   * @param {TemplateData} data - Dynamic data to pass into the template
   * @returns {Promise<{ html: string, text: string }>} Rendered email body as HTML and fallback plain text
   *
   * @throws {AppError} If the template file is missing or rendering fails
   *
   * @example
   * const emailOutput = await emailTemplateService.renderTemplate('account-verification', {
   *   name: 'John Doe',
   *   verificationUrl: 'https://example.com/verify?token=abc123',
   *   expiryHours: 24
   * });
   *
   * console.log(emailOutput.html); // full rendered HTML
   * console.log(emailOutput.text); // simplified fallback text
   */
  async renderTemplate(templateName: string, data: TemplateData): Promise<{ html: string; text: string }> {
    const cacheKey = templateName;

    try {
      let template = emailConfig.templateCache ? this.templateCache.get(cacheKey) : undefined;

      if (!template) {
        const templatePath = getEmailTemplatePath(templateName);
        simpleLogger.debug('[EmailTemplateService] Loading Pug template:', { templatePath });

        //for testing
        //emailTemplateService.clearCache();

        const pugContent = await readFile(templatePath, 'utf-8');
        template = pug.compile(pugContent, {
          filename: templatePath,
          basedir: path.dirname(templatePath),
          cache: emailConfig.templateCache,
        });

        if (emailConfig.templateCache) {
          this.templateCache.set(cacheKey, template);
        }
      }

      const html = template({
        ...data,
        appName: extraConfigData.appName,
        logoUrl: extraConfigData.logoUrl,
        year: new Date().getFullYear()
      });

      return {
        html,
        text: this.generateTextFallback(html)
      };
    } catch (error) {
      simpleLogger.error('[EmailTemplateService] Template rendering failed:', {
        templateName,
        error: error instanceof Error ? error.message : error,
      });
      throw AppError.ServiceUnavailable(`Email template rendering failed for "${templateName}"`);
    }
  }

   /**
   * Converts rendered HTML content into a simplified plain text fallback.
   * This is useful for email clients that do not support HTML.
   *
   * @param {string} html - The rendered HTML email body
   * @returns {string} Plain text version
   */
  private generateTextFallback(html: string): string {
    return html
      .replace(/<style[^>]*>.*<\/style>/gms, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

   /**
   * Clears the in-memory Pug template cache.
   * Useful during development or when templates are updated on disk.
   *
   * @example
   * emailTemplateService.clearCache();
   */
  clearCache(): void {
    this.templateCache.clear();
    simpleLogger.debug('[EmailTemplateService] Template cache cleared');
  }
}

export const emailTemplateService = new EmailTemplateService();