import { isDevMode } from '@/config/appConfig';
import bcrypt from 'bcryptjs';
import sanitize from 'sanitize-html';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';
import { AppError } from '@/utils/tools/appError';
import util from 'util'; // Node's util for better object logging
//import { simpleLogger } from './simpleLogger';

/**
 * Sanitizes a string by removing all HTML tags and attributes to prevent XSS.
 * 
 * @param str - The string to sanitize.
 * @returns The sanitized plain-text string.
 * @throws {AppError} If the input is not a string.
 * 
 * @example
 * const clean = sanitizeString('<script>alert("XSS")</script>Hello');
 * console.log(clean); // "Hello"
 */
export function sanitizeString(str: unknown): string {
  if (typeof str !== 'string') {
    throw new Error(`Invalid input: ${str} expected string value`);
  }

  return sanitize(str, {
    allowedTags: [],
    allowedAttributes: {}
  });
}

/**
 * Formats a given string based on a specified formatting flag.
 *
 * - 1: UPPERCASE
 * - 2: Capitalize (First letter uppercase, rest lowercase)
 * - 3: lowercase
 * - 4: Title Case (Each word capitalized)
 *
 * @param input - The input string to be formatted.
 * @param flag - An integer indicating the format type.
 * @returns The formatted string.
 * @throws Error if arguments are invalid or flag is out of range.
 */
export type StringFormat = 1 | 2 | 3 | 4
export function formatString(input: unknown, flag: unknown): string {
  // Debug log for tracing CASL calls
//  simpleLogger.debug(
//    `[formatString] Called with:\n  raw input: ${util.inspect(input, { depth: null })}\n  raw flag: ${util.inspect(flag, { depth: null })}\n  typeof input: ${typeof input}\n  typeof flag: ${typeof flag}`
//  );

  // Ensure string
  if (input == null) {
    throw new Error('[formatString] Input is required.');
  }
  const stringInput = String(input).trim();

  // Ensure number flag
  const numberFlag = Number(flag);
  if (!Number.isInteger(numberFlag) || numberFlag < 1 || numberFlag > 4) {
    throw new Error(
      `[formatString] Flag must be an integer between 1 and 4. Got: ${util.inspect(flag)}`
    );
  }

  switch (numberFlag as StringFormat) {
    case 1:
      return stringInput.toUpperCase();
    case 2:
      return stringInput.charAt(0).toUpperCase() + stringInput.slice(1).toLowerCase();
    case 3:
      return stringInput.toLowerCase();
    case 4:
      return stringInput
        .toLowerCase()
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
  }
}

  /**
   * Hashes a plaintext password using bcrypt with a default of 10 salt rounds.
   *
   * @param password - The plaintext password to hash.
   * @returns A promise that resolves to the hashed password string.
   * @throws Error - If the password is invalid or if hashing fails.
   *
   * @example
   * const hashed = await hashPassword('SecurePa$$w0rd');
   * // Store `hashed` securely in your database
   */
  export async function hashPassword(password: string): Promise<string> {
    if (!password || typeof password !== 'string') {
      throw new Error('Invalid password provided. Must be a non-empty string.');
    }
  
    try {
      const salt = await bcrypt.genSalt(10);
      return await bcrypt.hash(password, salt);
    } catch (error) {
      throw new Error(`${ isDevMode ? `Failed to hash password: ${(error as Error).message}` : 'Access denied: The system cannot processed the given password' }`);
    }
  }  

  /**
   * Compares a plaintext password with a hashed password to determine if they match.
   *
   * @param password - The plaintext password input by the user.
   * @param hash - The hashed password retrieved from storage (eg., database).
   * @returns A promise that resolves to `true` if the password matches the hash, or `false` otherwise.
   * @throws Error - If inputs are invalid or if the comparison fails internally.
   *
   * @example
   * const match = await isPasswordMatch('user-input-pass', storedHash);
   * if (!match) throw new Error('Invalid credentials');
   */
  export async function isPasswordMatch(password: string, hashedPassword: string): Promise<boolean> {
    if (typeof password !== 'string' || typeof hashedPassword !== 'string') {
      throw new Error('Invalid input: password and hash must be strings.');
    }
  
    try {
      return await bcrypt.compare(password, hashedPassword);
    } catch (error) {
      throw new Error(isDevMode ? `Password comparison failed: ${(error as Error).message}` : 'Incorrect password. Please try again.');
    }
  }

/**
 * Validates and sanitizes an input value to a strict boolean.
 *
 * Accepts: boolean, 'true', 'false', 1, 0 (case-insensitive)
 *
 * @param value - The input value as a string, number, or boolean.
 * @returns The corresponding boolean value.
 * @throws {Error} If the input is not a recognizable boolean representation.
 *
 * @example
 * validateAndSanitizeBoolean(true);        // true
 * validateAndSanitizeBoolean('false');     // false
 * validateAndSanitizeBoolean(1);           // true
 * validateAndSanitizeBoolean('invalid');   // throws
 */
export const validateAndSanitizeBoolean = (value: string | number | boolean): boolean => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const sanitized = sanitizeString(value).toLowerCase();
    if (sanitized === 'true') return true;
    if (sanitized === 'false') return false;
  }

  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
  }

  throw new Error(
    logEnvBasedMsg(
      '[validateAndSanitizeBoolean] Invalid input: expected boolean, "true", "false", 1, or 0.',
      'Invalid input: Failed to convert value to expected type.'
    )
  );
};

/**
 * Throws an error if the provided request body is null or empty.
 *
 * Useful for validating that a request contains data before proceeding with further validation or business logic.
 *
 * @param {object} options - Options for the function.
 * @param {Record<string, any> | undefined | null} options.reqBody - The request body to validate.
 * @param {string} [options.customMsg] - Optional custom error message. Defaults to "No valid changes detected."
 *
 * @throws {AppError} Throws a `NotFound` error if the body is missing or contains no values.
 *
 * @example
 * // Example usage in controller
 * handleNullRequestBody({ reqBody: req.body, customMsg: 'No data provided for registration' });
 */
export const handleNullRequestBody = ({
  reqBody,
  customMsg = '',
}: {
  reqBody: Record<string, any> | undefined | null;
  customMsg?: string;
}): void => {
  const msg = customMsg || 'No valid changes detected.';
  
  if (!reqBody || Object.keys(reqBody).length === 0) {
    throw AppError.NotFound(msg);
  }
};


/**
 * Validates a website URL format
 * @param {string} url - The URL to validate
 * @returns {boolean} - True if valid, false otherwise
 * @example
 * validateWebsiteURL('https://example.com'); // true
 * validateWebsiteURL('invalid.url');        // false
 */
//export const validateWebsiteURL = (url: string): boolean => {
//  const pattern = /^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z]{2,}){1,2}(\/.*)?$/i;
//  return pattern.test(url);
//}
