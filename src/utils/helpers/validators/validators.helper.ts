import { Types, Model, Document, ClientSession, HydratedDocument } from 'mongoose';
import { toObjectId } from '@/utils/tools/idConverter';
import { AppError } from '@/utils/tools/appError';
import { __debug } from '@/config/others/debuggingConfig';
import { Request } from 'express';
import { PHONE_REGEX } from '@/models/validators/validator.helpers';

/**
 * Interface describing duplicate field data structure
 */
interface IDuplicateFieldData {
  value: any;
  existingId: Types.ObjectId;
  fieldAlias: string;
}

/**
 * Options for checking duplicate entities
 */
interface ICheckDuplicateOptions {
  session?: ClientSession;
  customMessage?: string;
  businessId?: string | Types.ObjectId;
  tenantField?: string;
  allowBypass?: boolean;
  fieldAliases?: Record<string, string>;
}

/**
 * Error data structure for duplicate entity errors
 */
interface IDuplicateErrorData {
  code: string;
  duplicateFields: string[];
  conflictingValues: Record<string, any>;
  existingEntities: Record<string, Types.ObjectId>;
  tenantId: string | Types.ObjectId;
  fieldAliases?: Record<string, string>;
}

/**
 * Validators class providing various validation utilities
 * @class Validators
 * @description A collection of validation utilities for database operations
 */
class Validators {
/**
 * Checks for duplicate fields in a multi-tenant collection with strict isolation
 * @template T - Mongoose document type
 * @param {Model<T>} model - Mongoose model to query against
 * @param {Record<string, any>} query - Fields to check for duplicates
 * @param {ICheckDuplicateOptions} options - Configuration options
 * @returns {Promise<void>} - Resolves if no duplicates found
 * @throws {AppError} - Throws error if duplicates found (unless bypass is enabled)
 * 
 * @example
 * // Basic usage
 * await validators.checkDuplicateEntities(UserModel, { email: 'test@example.com' }, { 
 *   businessId: 'business123' 
 * });
 * 
 * @example
 * // With field aliases
 * await validators.checkDuplicateEntities(UserModel, {
 *   email: 'test@example.com',
 *   username: 'testuser'
 * }, {
 *   businessId: 'business123',
 *   fieldAliases: {
 *     email: 'Email Address',
 *     username: 'Username'
 *   }
 * });
 * 
 * @example
 * // Excluding current user from duplicate check (e.g., during profile update)
 * await validators.checkDuplicateEntities(UserModel, {
 *   email: 'test@example.com',
 *   _id: { $ne: currentUserId } // Exclude the current user's own document
 * }, {
 *   businessId: 'business123'
 * });
 */
  public async checkDuplicateEntities<T = any>(
    model: Model<T>,
    query: Record<string, any> = {},
    options: ICheckDuplicateOptions = {}
  ): Promise<void> {
    const {
      session = null,
      customMessage = null,
      businessId = null,
      tenantField = 'business',
      fieldAliases = {}
    } = options;

    if (!businessId) {
      throw AppError.BadRequest('Business ID is required for tenant isolation');
    }

    const tenantId = Types.ObjectId.isValid(businessId) 
      ? toObjectId(businessId)
      : businessId;

    // Separate query operators from field values
    const operators: Record<string, any> = {};
    const fieldsToCheck: Record<string, any> = {};

    Object.entries(query).forEach(([key, value]) => {
      if (key.startsWith('$')) {
        operators[key] = value;
      } else if (value !== undefined && value !== null) {
        if (typeof value === 'object' && value.$ne) {
          operators[key] = { $ne: toObjectId(value.$ne) };
        } else {
          fieldsToCheck[key] = typeof value === 'string' 
            ? (key === 'email' ? value.toLowerCase().trim() : value.trim())
            : value;
        }
      }
    });

    if (Object.keys(fieldsToCheck).length === 0) {
      throw AppError.BadRequest('No valid fields provided for duplicate check');
    }

    // Build individual queries for each field with all operators
    const fieldQueries = Object.entries(fieldsToCheck).map(([key, value]) => ({
      [tenantField]: tenantId,
      [key]: value,
      ...operators
    }));

    // Execute parallel queries to find all duplicates
    const duplicateResults = await Promise.all(
        fieldQueries.map(fieldQuery => 
        model.findOne(fieldQuery as any) // Cast to any to bypass strict type checking
            .select(Object.keys(fieldsToCheck).join(' '))
            .session(session)
            .lean()
            .exec() // Add exec() to properly execute the query
        )
    );
    
    // Collect all duplicate fields and their values
    const allDuplicates: Record<string, IDuplicateFieldData> = {};
    duplicateResults.forEach((result, index) => {
        if (result) {
        const field = Object.keys(fieldsToCheck)[index];
        const typedResult = result as unknown as { _id: Types.ObjectId }; // Type assertion
        allDuplicates[field] = {
            value: fieldsToCheck[field],
            existingId: typedResult._id,
            fieldAlias: fieldAliases[field] || field
        };
        }
    });

    if (Object.keys(allDuplicates).length > 0) {
      const duplicateFields = Object.keys(allDuplicates);
      const conflictingValues = Object.fromEntries(
        Object.entries(allDuplicates).map(([field, data]) => [field, data.value])
      );

      const message = customMessage || this.generateDuplicateMessage(allDuplicates, fieldAliases);
      const errorData: IDuplicateErrorData = {
        code: 'MULTIPLE_DUPLICATE_ENTRIES',
        duplicateFields,
        conflictingValues,
        existingEntities: Object.fromEntries(
          Object.entries(allDuplicates).map(([field, data]) => [field, data.existingId])
        ),
        tenantId,
        fieldAliases
      };

      __debug(errorData);
      
      throw AppError.Conflict(message);
    }
  }

/**
 * Validates that the given required fields exist in req.body.
 * @param req Express request object
 * @param fields Array of required field names
 * @throws AppError with user-friendly message if any fields are missing
 */
 public validateRequiredFields(req: Request, fields: string[]): void {
  if (!req.body) {
    throw AppError.BadRequest('req.body is required');
  }
  const missingFields = fields.filter(field => {
    const value = req.body[field];
    return value === undefined || value === null || value === '';
  });

  if (missingFields.length > 0) {
    const fieldList = missingFields.join(', ');
    throw AppError.BadRequest(`Missing required field(s): ${fieldList}`);
  }
}

/**
 * Extracts a Mongoose model by key from a model or model map.
 * @param models - A Mongoose model or a Record of models.
 * @param key - The key to use if models is a Record.
 * @returns The resolved Mongoose model.
 * 
 * @example 
 * const BusinessOwner = resolveModel(models, userRoles.BUSINESS_OWNER);
 * this._validateModelContext([BusinessOwner], businessObjId);
 */
public resolveModel<T = any, TQueryHelpers = {}, TMethods = {}>(
  models: Model<T, TQueryHelpers, TMethods> | Record<string, Model<T, TQueryHelpers, TMethods>>,
  key: string
): Model<T, TQueryHelpers, TMethods> {

  // Type guard to check if input is a Model
  const isModel = (obj: any): obj is Model<T, TQueryHelpers, TMethods> => {
    return obj instanceof Model || 
           (typeof obj === 'function' && 'modelName' in obj && 'find' in obj);
  };

  let resolvedModel: Model<T, TQueryHelpers, TMethods>;
  
  if (isModel(models)) {
    // Direct model case
    resolvedModel = models;
  } else if (typeof models === 'object' && models !== null) {
    // Record case
    if (!(key in models)) {
      throw AppError.InternalServerError(
        `Model key '${key}' not found in models. Available keys: ${Object.keys(models).join(', ')}`
      );
    }
    
    const potentialModel = models[key];
    if (!isModel(potentialModel)) {
      throw AppError.InternalServerError(
        `Model at key '${key}' is not a valid Mongoose model`
      );
    }
    resolvedModel = potentialModel; 
  } else {
    throw AppError.InternalServerError(
      `Invalid models parameter provided to _resolveModel. Expected Model or Record, got ${typeof models}`
    );
  }

  // Additional validation
  if (!resolvedModel?.modelName || typeof resolvedModel.find !== 'function') {
    throw AppError.InternalServerError(
      `Resolved model for key '${key}' is not a properly initialized Mongoose model`
    );
  }

  return resolvedModel;
}

/**
 * Validates model context and/or business object ID
 * @protected
 * @template T - The Mongoose model type
 * @param {Model<T> | Model<T>[]} models - Single model or array of models to validate
 * @param {Types.ObjectId} [businessObjId] - Optional business object ID to validate
 * @returns {{
*   models: Model<T>[],
*   businessObjId?: Types.ObjectId
* }} Normalized and validated context
* @throws {AppError} When validation fails
* 
* @example
* // Validate single model
* const { models } = this.validateModelContext(UserModel);
* 
* @example
* // Validate multiple models
* const { models } = this.validateModelContext([UserModel, ProductModel]);
* 
* @example
* // Validate businessObjId only
* const { businessObjId } = this.validateModelContext(null, someId);
* 
* @example
* // Validate both models and businessObjId
* const context = this.validateModelContext([UserModel, OrderModel], orderId);
*/
public validateModelContext<T>(
 models: Model<T> | Model<T>[] | null | undefined,
 businessObjId?: Types.ObjectId
): {
 models: Model<T>[];
 businessObjId?: Types.ObjectId;
} {
 // Validate at least one parameter is provided
 if (!models && !businessObjId) {
   throw AppError.BadRequest('No valid model context provided - must provide either models or businessObjId');
 }

 // Normalize models to array
 const normalizedModels = models 
   ? (Array.isArray(models) ? models : [models])
   : [];

 // Validate models if provided
 if (normalizedModels.length > 0) {
   for (const [index, model] of normalizedModels.entries()) {
     if (!model || !(model.prototype instanceof Model)) {
      //debuging
      console.log('[Base Controller] Debugging Models:', {
        modelName: model?.modelName,
        isFunction: typeof model === 'function',
        hasFindMethod: typeof model?.find === 'function',
        prototypeType: Object.prototype.toString.call(model),
      });
      
       throw AppError.BadRequest(
         `Invalid model at position ${index + 1} - must be a Mongoose model instance`);
     }
   }
 }

 // Validate businessObjId if provided
 let validatedBusinessObjId: Types.ObjectId | undefined;
 if (businessObjId) {
   if (!Types.ObjectId.isValid(businessObjId)) {
     throw AppError.BadRequest(`Invalid business object ID format: ${ businessObjId }`);
   }
   validatedBusinessObjId = businessObjId;
 }

 return {
   models: normalizedModels,
   ...(validatedBusinessObjId && { businessObjId: validatedBusinessObjId })
 };
}

/**
 * Validates and cleans a phone number according to E.164 standard.
 *
 * Removes any leading '+' and ensures the number starts with a valid international code (1–9)
 * and contains 2–15 digits in total.
 *
 * @param {string} value - The phone number to validate.
 * @returns {string} - The cleaned, valid phone number (without '+').
 * @throws {AppError.BadRequest} - Throws if the phone number is empty or invalid.
 *
 * @example
 * validatePhoneNumber("+2348012345678"); // returns "2348012345678"
 * validatePhoneNumber("2348012345678");  // returns "2348012345678"
 * validatePhoneNumber("08012345678");    // throws AppError.BadRequest
 */
public validatePhoneNumber(value: string): string {
  if (!value || value.trim() === "") {
    throw AppError.BadRequest("Please enter a valid phone number.");
  }

  // Trim whitespace
  let cleaned = value.trim();

  // Remove any leading '+' or other non-digit characters
  cleaned = cleaned.replace(/^[^\d]+/, "");

  // Validate against E.164 regex
  if (!PHONE_REGEX.test("+" + cleaned)) {
    throw AppError.BadRequest(
      "Invalid phone number. Ensure it starts with a valid international code and has 2–15 digits."
    );
  }

  return cleaned; //Returns cleaned number without '+', ready for storage
}

  /**
   * Generates a default error message for duplicate fields
   * @private
   * @param {Record<string, IDuplicateFieldData>} duplicates - Duplicate field data
   * @param {Record<string, string>} aliases - Field name aliases
   * @returns {string} - Generated error message
   */
  private generateDuplicateMessage(
    duplicates: Record<string, IDuplicateFieldData>,
    aliases: Record<string, string> = {}
  ): string {
    const fieldEntries = Object.entries(duplicates);
    
    if (fieldEntries.length === 1) {
      const [field, data] = fieldEntries[0];
      const displayName = aliases[field] || field;
      return `${displayName}: '${data.value}' already registered in your business. Please use a different value.`;
    }

    const fieldList = fieldEntries.map(([field, data]) => {
      const displayName = aliases[field] || field;
      return `${displayName}: '${data.value}'`;
    }).join(', ');

    return `${fieldList} already registered in your business. Please use unique values.`;
  }

}

export const validators = new Validators();