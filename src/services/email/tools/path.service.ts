import path from 'path';
import { emailConfig } from '@/config/email/emailConfig';

/**
 * Path service for email template-related file operations.
 */
export class PathService {
  /**
   * Get the absolute path to the email templates directory.
   * 
   * @returns {string} The full path to the email templates directory
   */
  static getEmailTemplatesDir(): string {
    const projectRoot = process.cwd();
    return path.join(projectRoot, emailConfig.templateDir);
  }

  /**
   * Get the full path to a specific email template file.
   * 
   * @param {string} templateName - The base name of the template (without extension)
   * @returns {string} The full path to the template file with extension
   */
  static getEmailTemplatePath(templateName: string): string {
    return path.join(
      this.getEmailTemplatesDir(),
      `${templateName}${emailConfig.templateExt}`
    );
  }

  /**
   * Get the root directory of the project.
   * 
   * @returns {string} The absolute path to the project root
   */
  static getProjectRoot(): string {
    return process.cwd();
  }
}

// Legacy function exports (deprecated, prefer class methods)
export function getEmailTemplatesDir(): string {
  return PathService.getEmailTemplatesDir();
}

export function getEmailTemplatePath(templateName: string): string {
  return PathService.getEmailTemplatePath(templateName);
}

export function getProjectRoot(): string {
  return PathService.getProjectRoot();
}