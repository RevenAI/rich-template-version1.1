/**
 * @file Joi validation utility with smart async/sync detection
 * @module utils/validation
 * @description A robust validation utility that automatically handles both synchronous 
 * and asynchronous Joi validations with consistent error handling and schema caching.
 */

//import Joi, { 
//  Schema,
//  ValidationError, 
//  ValidationErrorItem, 
//  ValidationOptions,
//} from 'joi';

import { AppError } from '@/utils/tools/appError';
import { isDevMode } from '@/config/appConfig';

import Joi from 'joi';

type Schema<T = any> = Joi.Schema<T>;
type ValidationError = Joi.ValidationError;
type ValidationErrorItem = Joi.ValidationErrorItem;
type ValidationOptions = Joi.ValidationOptions;

/**
 * Formatted validation error detail
 * @typedef {Object} ValidationErrorDetail
 * @property {string} field - Dot-notation path to invalid field
 * @property {string} message - Human-readable error message
 * @property {string} type - Joi error type identifier
 * @property {Object} [context] - Additional error context
 */
interface ValidationErrorDetail {
  field: string;
  message: string;
  type: string;
  context?: Record<string, any>;
}

/**
 * Validation parameters
 * @typedef {Object} ValidateWithJoiParams
 * @template T
 * @property {Schema<T>} schema - Joi schema to validate against
 * @property {*} data - Data to validate
 * @property {Object} [context={}] - Validation context for references
 * @property {ValidationOptions} [joiOptions={}] - Additional Joi options
 * @property {Function} [customErrorHandler] - Custom error formatter function
 */
interface ValidateWithJoiParams<T = any> {
  schema: Schema<T>;
  data: unknown;
  context?: Record<string, any>;
  joiOptions?: ValidationOptions;
  customErrorHandler?: (errors: ValidationErrorDetail[]) => AppError | Promise<AppError>;
}

const schemaCache = new Map<Schema, Schema>();

/**
 * Default Joi validation options
 * @type {ValidationOptions}
 */
const defaultOptions: ValidationOptions = {
  abortEarly: false,
  stripUnknown: { objects: true, arrays: false },
  noDefaults: true,
  presence: 'required'
};

/**
 * Formats Joi validation errors into a consistent structure
 * @function
 * @param {ValidationError} error - The Joi validation error
 * @returns {ValidationErrorDetail[]} Formatted error details
 * 
 * @example
 * try {
 *   Joi.assert({}, Joi.object({ name: Joi.string().required() }));
 * } catch (err) {
 *   const errors = formatJoiError(err);
 *   // Returns: [{ field: 'name', message: 'is required', type: 'any.required' }]
 * }
 */
function formatJoiError(error: ValidationError): ValidationErrorDetail[] {
  return error.details.map((d: ValidationErrorItem) => ({
    field: d.path.join('.'),
    message: d.message.replace(/['"]+/g, ''),
    type: d.type,
    context: d.context ? { ...d.context } : undefined
  }));
}

/**
 * Smart validation function that automatically handles both synchronous and asynchronous schemas
 * @async
 * @function validateWithJoi
 * @template T
 * @param {ValidateWithJoiParams<T>} params - Validation parameters
 * @returns {Promise<T>} Validated and sanitized data
 * @throws {AppError} Will throw formatted validation errors
 * 
 * @example <caption>Basic Synchronous Validation</caption>
 * const schema = Joi.object({
 *   username: Joi.string().min(3).required(),
 *   age: Joi.number().integer().min(18)
 * });
 * 
 * // Can be used with or without await
 * const validated = await validateWithJoi({
 *   schema,
 *   data: { username: 'johndoe', age: 25 }
 * });
 * 
 * @example <caption>Asynchronous Validation</caption>
 * const asyncSchema = Joi.object({
 *   email: Joi.string().email().external(checkEmailUnique),
 *   username: Joi.string().external(checkUsernameAvailable)
 * });
 * 
 * // Requires await
 * const user = await validateWithJoi({
 *   schema: asyncSchema,
 *   data: req.body
 * });
 * 
 * @example <caption>With Validation Context</caption>
 * const roleSchema = Joi.object({
 *   permissions: Joi.array().items(Joi.string())
 *     .when('$role', { is: 'admin', then: Joi.array().min(1) })
 * });
 * 
 * const validated = await validateWithJoi({
 *   schema: roleSchema,
 *   data: { permissions: [] },
 *   context: { role: 'admin' } // Will require at least one permission
 * });
 * 
 * @example <caption>Custom Error Handling</caption>
 * const validated = await validateWithJoi({
 *   schema: userSchema,
 *   data: input,
 *   customErrorHandler: (errors) => {
 *     const messages = errors.map(e => `${e.field}: ${e.message}`);
 *     return new AppError({
 *       statusCode: 400,
 *       message: `Validation failed: ${messages.join(', ')}`
 *     });
 *   }
 * });
 * 
 * @example <caption>Async Custom Error Handler</caption>
 * const validated = await validateWithJoi({
 *   schema: userSchema,
 *   data: input,
 *   customErrorHandler: async (errors) => {
 *     const translated = await translateErrors(errors);
 *     return new AppError({
 *       statusCode: 400,
 *       message: 'Invalid data',
 *       details: translated
 *     });
 *   }
 * });
 */
async function validateWithJoi<T = any>({
  schema,
  data,
  context = {},
  joiOptions = {},
  customErrorHandler
}: ValidateWithJoiParams<T>): Promise<T> {
  try {
    if (!Joi.isSchema(schema)) {
      throw new AppError({
        statusCode: 500,
        message: 'Invalid validation schema provided',
        isOperational: false
      });
    }

    const effectiveSchema = getCachedSchema(schema);
    const options: ValidationOptions = { ...defaultOptions, ...joiOptions, context };

    const value = await effectiveSchema.validateAsync(data, options);
    return value as T;
  } catch (err) {
    if (err instanceof AppError) throw err;
    
    if (Joi.isError(err)) {
      const formattedErrors = formatJoiError(err);
      
      if (typeof customErrorHandler === 'function') {
        const handlerResult = customErrorHandler(formattedErrors);
        throw handlerResult instanceof Promise ? await handlerResult : handlerResult;
      }

      throw new AppError({
        statusCode: 422,
        message: 'Validation failed',
        details: formattedErrors,
        isOperational: true
      });
    }

    throw new AppError({
      statusCode: 500,
      message: 'Validation processing error',
      details: {
        originalError: err instanceof Error ? err.message : 'Unknown error',
        ...(isDevMode && err instanceof Error ? { stack: err.stack } : {})
      },
      isOperational: false
    });
  }
}

/**
 * Caches schemas and their async detection results
 * @private
 * @function getCachedSchema
 * @param {Schema} schema - The schema to cache
 * @returns {Schema} The cached schema
 */
function getCachedSchema(schema: Schema): Schema {
  if (!schemaCache.has(schema)) {
    schemaCache.set(schema, schema);
  }
  return schemaCache.get(schema)!;
}

export {
  validateWithJoi,
  formatJoiError,
  Joi,
  defaultOptions,
  //type ValidationOptions,
  ValidationOptions,
  type ValidationErrorDetail
};