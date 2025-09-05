import path from 'path';
import { createHash } from 'crypto';
import { AppError } from '../tools/appError';

/**
 * Sanitizes filenames to prevent directory traversal and malicious characters
 * @param filename Original filename
 * @returns Sanitized filename with extension preserved
 */
export const sanitizeFilename = (filename: string): string => {
  if (!filename) return 'unnamed_file';
  
  // Get base name and extension separately
  const ext = path.extname(filename);
  let base = path.basename(filename, ext);

  // Remove illegal characters and truncate
  base = base
    .replace(/[^a-zA-Z0-9-_]/g, '_')  // Replace special chars
    .replace(/_+/g, '_')               // Collapse underscores
    .substring(0, 100);                // Limit length

  // Handle empty base case
  if (!base.trim()) base = 'file';

  // Sanitize extension
  const cleanExt = ext
    .replace(/[^a-zA-Z0-9.]/g, '')
    .substring(0, 10);

  return `${base}${cleanExt}`;
};

/**
 * Generates a secure version of the filename with hash
 * @param filename Original filename
 * @returns Hashed filename with original extension
 */
export const generateHashedFilename = (filename: string): string => {
  const ext = path.extname(filename);
  const base = path.basename(filename, ext);
  
  const hash = createHash('sha256')
    .update(base)
    .digest('hex')
    .substring(0, 16);

  return `${hash}${ext}`;
};

/**
 * Sanitizes file content by checking for malicious patterns
 * @param buffer File content buffer
 * @param mimeType File MIME type
 * @throws AppError if malicious content detected
 */
export const sanitizeFileContent = (buffer: Buffer, mimeType: string): void => {
  // Check for PHP tags in non-PHP files
  if (!mimeType.includes('php') && buffer.toString().match(/<\?php/)) {
    throw AppError.UnprocessableEntity('Malicious file content detected');
  }

  // Check for HTML/JS injections
  if (mimeType.startsWith('text/') || mimeType.includes('html')) {
    const content = buffer.toString();
    if (content.match(/<script.*?>|javascript:/i)) {
        throw AppError.UnprocessableEntity('Malicious script tags detected');
    }
  }
};