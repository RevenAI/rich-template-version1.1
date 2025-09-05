import Joi, { StringSchema } from 'joi';
import { formatString, sanitizeString } from '@/utils/helpers/validations.helper';
import { AppError } from '@/utils/tools/appError';

/**
 * Returns a Joi schema for validating an email address.
 *
 * @param strictTLD - If true, enforces top-level domain validation (e.g., `.com`, `.org`). Defaults to true.
 * @returns Joi schema for email validation.
 *
 * @throws Error - If `strictTLD` is not a boolean.
 */
export const validateEmail = (strictTLD: boolean = true): Joi.StringSchema => {
  if (typeof strictTLD !== 'boolean') {
    throw new Error('strictTLD must be a boolean value');
  }

  return Joi.string()
    .email({ tlds: { allow: strictTLD } })
    .trim()
    .lowercase()
    .required()
    .messages({
      'string.email': 'Invalid email address format.',
      'any.required': 'Email is required.',
      'string.empty': 'Email cannot be empty.',
    });
};

/**
 * Validates an email address using the Joi schema and throws an error if invalid.
 *
 * @param email - The email address to validate.
 * @param strictTLD - If true, enforces top-level domain validation (defaults to true).
 * @returns The validated and normalized email address.
 *
 * @throws AppError - If validation fails.
 */
export const runEmailValidation = (email: string, strictTLD: boolean = true): string => {
  const { error, value } = validateEmail(strictTLD).validate(email);
  if (error) {
    throw new Error(error.message);
  }
  return value;
};

/**
 * Returns a Joi schema for validating passwords.
 *
 * Requirements:
 * - Minimum 8 characters, maximum 15 characters.
 * - At least one uppercase letter.
 * - At least one lowercase letter.
 * - At least one number.
 * - At least one special character.
 *
 * Example (Joi use):
 * ```ts
 * import { validatePassword } from '@/utils/validators';
 * const { error, value } = validatePassword().validate(password);
 * if (error) throw new AppError(400, error.message);
 * ```
 *
 * @returns Joi.StringSchema for password validation.
 */

//first version that returns Joi schema and mongoose validator expect custom validator to return boolen
export const validatePassword = (): Joi.StringSchema<string> => {
  return Joi.string()
    .min(8)
    .max(15)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])/)
    .message(
      'Password must be 8–15 characters long, include at least one uppercase letter, one lowercase letter, one number, and one special character.'
    )
    .required()
    .messages({
      'string.empty': 'Password cannot be empty.',
      'string.pattern.base': 'Password format is invalid.',
      'string.min': 'Password must be at least 8 characters.',
      'string.max': 'Password must not exceed 15 characters.',
      'any.required': 'Password is required.',
    });
};


/**
 * Validates a password against strong requirements.
 *
 * Requirements:
 * - 8–15 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one number
 * - At least one special character
 *
 * @param password - The password string to validate.
 * @returns True if valid, otherwise false.
 */
/* export const isPasswordValid = (password: string): boolean => {
  const schema = Joi.string()
    .min(8)
    .max(15)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])/)
    .required();

  const { error } = schema.validate(password);
  return !error;
};
 */

/**
 * Validates a password using Joi and returns a boolean for use in Mongoose.
 *
 * Example (Mongoose schema):
 * ```ts
 * password: {
 *   type: String,
 *   required: true,
 *   validate: {
 *     validator: isPasswordValid,
 *     message: 'Password must be 8–15 characters long and meet complexity rules.'
 *   }
 * }
 * ```
 *
 * @param value - The password string to validate.
 * @returns true if valid, false if invalid.
 */
//export const isPasswordValid = (value: string): boolean => {
//  const { error } = validatePassword().validate(value);
//  return !error;
//};


/**
 * Validates a mobile number to ensure it matches international format standards.
 *
 * The number must:
 * - Be 9 to 15 digits long
 * - Start with a non-zero digit
 * - Optionally begin with a "+" for international format
 *
 * @param {string} value - The mobile number to validate (e.g., "+2348012345678")
 * @returns {string | null} A Joi error message if invalid; otherwise, `null` if the number is valid
 *
 * @example
 * const error = validateMobileNumber('+2348012345678');
 * if (error) {
 *   throw AppError.BadRequest(error);
 * }
 */
export function validateMobileNumber(value: string): string | null {
  const schema = Joi.string()
    .pattern(/^\+?[1-9]\d{8,14}$/)
    .message(
      'Invalid mobile number format. It should start with a non-zero digit, be in international format (e.g., +1234567890), and be 9 to 15 digits long.'
    )
    .required();

  const { error } = schema.validate(value);
  return error?.message ?? null;
}


/**
 * Validates a passport image file object for correct MIME type and file size.
 * 
 * - Accepted MIME types: `image/jpeg`, `image/png`, `image/jpg`
 * - Maximum size: 5MB
 *
 * @returns Joi schema object for validating uploaded image file fields.
 *
 * @example
 * ```ts
 * const file = {
 *   filename: 'passport.jpg',
 *   mimetype: 'image/jpeg',
 *   size: 4200000,
 * };
 *
 * const schema = validatePassportFile();
 * const { error, value } = schema.validate(file);
 * if (error) throw new Error(error.message);
 * ```
 */
export function validatePassportFile(): Joi.ObjectSchema {
  return Joi.object({
    filename: Joi.string()
      .required()
      .messages({ 'any.required': 'Filename is required.' }),

    mimetype: Joi.string()
      .valid('image/jpeg', 'image/png', 'image/jpg')
      .required()
      .messages({
        'any.only': 'Invalid file type. Only JPEG and PNG are allowed.',
        'any.required': 'MIME type is required.',
      }),

    size: Joi.number()
      .max(5 * 1024 * 1024) // 5MB
      .required()
      .messages({
        'number.max': 'File size must not exceed 5MB.',
        'any.required': 'File size is required.',
      }),
  }).required();
}

/**
 * Validates a website URL with strict protocol and domain checks.
 *
 * Features:
 * - Requires `http` or `https` protocol
 * - Must contain a valid domain (i.e., includes a `.`)
 * - Prevents malformed or insecure URLs
 * - Returns descriptive error messages
 *
 * @returns {StringSchema} Joi string schema for URL validation
 *
 * @example
 * ```ts
 * const schema = validateWebsiteURL();
 * const { error, value } = schema.validate('https://example.com');
 * if (error) throw new Error(error.message);
 * ```
 *
 * @example
 * ```ts
 * const invalid = schema.validate('ftp://malformed.org');
 * // error.message => "URL must start with http:// or https://"
 * ```
 */
export function validateWebsiteURL(): StringSchema {
  return Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .custom((value, helpers) => {
      try {
        const url = new URL(value);
        if (!url.hostname.includes('.')) {
          return helpers.error('any.invalid');
        }
        return value;
      } catch {
        return helpers.error('any.invalid');
      }
    })
    .messages({
      'string.uri': 'URL must start with http:// or https://',
      'any.invalid': 'URL must contain a valid domain (e.g., example.com)',
    });
}

const schema = Joi.string()
 // .required()
  .trim()
  .lowercase()
  .pattern(/^[a-z0-9-]+$/)
  .max(300)
  .custom((value, helpers) => {
    const formatted = sanitizeString(formatString(value, 3));
    if (!formatted) {
      return helpers.error('string.empty');
    }
    return formatted;
  }, 'Slug formatting')
  .messages({
    'string.pattern.base': 'Slug can only contain lowercase letters, numbers, and hyphens.',
    'string.max': 'Slug must be at most 300 characters long.',
   // 'any.required': 'Slug is required.',
    'string.empty': 'Slug cannot be empty after formatting.',
  });

/**
 * Validates and formats a slug.
 * @param {string} slug - The slug string to validate and format.
 * @returns {string} - The formatted slug if valid.
 * @throws {Error} - If validation fails.
 */
export function validateAndFormatSlug(slug: string): string {
  const { value, error } = schema.validate(slug);
  if (error) {
    throw AppError.BadRequest(error.details[0].message);
  }
  return value;
}
