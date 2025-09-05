import { Document } from 'mongoose';
import { Request } from 'express';
import { getBusinessModels } from '@/models/BusinessModels.model';
import { AppError } from '@/utils/tools/appError';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import { toObjectId } from '@/utils/tools/idConverter';
import { mongooseModel } from '@/types/schema/mongoose';

// Extended Document type that satisfies Record<string, unknown>
export type ExtendedDocument = Document & Record<string, unknown>;

export type CacheOptions = {
  allowPartial?: boolean;
  ignoreCache?: boolean;
};

export type ModelResult<T extends ExtendedDocument> = {
  models: Record<string, mongooseModel<T>> | mongooseModel<T>;
  missing: string[];
  businessObjId: ReturnType<typeof toObjectId>;
};

export type SingleModelResult<T extends ExtendedDocument> = Omit<ModelResult<T>, 'models'> & {
  model: mongooseModel<T>;
};

function isModelRecord<T extends ExtendedDocument>(
  models: mongooseModel<T> | Record<string, mongooseModel<T>>
): models is Record<string, mongooseModel<T>> {
  return typeof models === 'object' && models !== null && !('$where' in models);
}

function getModelNames(input: string | string[]): string[] {
  return Array.isArray(input) ? input : [input];
}

/**
 * Retrieves business-specific Mongoose models based on the current request context.
 * 
 * @template T - The Mongoose document type that extends ExtendedDocument
 * @param {Request} req - Express request object
 * @param {string | string[]} modelInput - Model identifier(s) to retrieve
 * @param {CacheOptions} [options] - Optional configuration
 * @returns {Promise<ModelResult<T>>} Resolved models and business context
 * 
 * @throws {AppError} When model resolution fails
 * 
 * @example
 * // Single model usage
 * const { models: UserModel } = await getModels<IUser>(req, ModelNames.USER);
 * const user = await UserModel.findById(userId);
 * 
 * @example
 * // Multiple models usage
 * const { models } = await getModels(req, [ModelNames.USER, ModelNames.STAFF]);
 * const staff = await models[ModelNames.STAFF].findOne({ role: 'admin' });
 * 
 * @example
 * // With cache options
 * const { models } = await getModels(req, ModelNames.CUSTOMER, { cache: false });
 */
export async function getModels<T extends ExtendedDocument = ExtendedDocument>(
  req: Request,
  modelInput: string | string[],
  options: CacheOptions = {}
): Promise<ModelResult<T>> {
  const modelNames = getModelNames(modelInput);

  try {
    const result = await getBusinessModels<T>(req, modelNames, options);

    if (typeof modelInput === 'string') {
      const model = isModelRecord(result.models) 
        ? result.models[modelInput] 
        : result.models;
      
      return {
        models: model,
        missing: result.missing,
        businessObjId: result.businessObjId
      };
    }

    return {
      models: isModelRecord(result.models) ? result.models : {},
      missing: result.missing,
      businessObjId: result.businessObjId
    };
  } catch (error) {
    await eventsLoggerHelper({
      error: 'Model resolution failed',
      modelNames,
      businessId: req.businessContext?.id,
      originalError: error instanceof Error ? error.message : String(error)
    }, 'modelErrors.log');

    throw AppError.InternalServerError(logEnvBasedMsg(
      `Model resolution failed: ${modelNames.join(', ')}`,
      'Unable to access requested model(s)'
    ));
  }
}

/**
 * Convenience wrapper for single model retrieval
 * 
 * @template T - Mongoose document type extending ExtendedDocument
 * @param req - Express request with business context
 * @param modelName - Model name to retrieve
 * @param options - Cache options
 * @returns Promise with single model and business context
 * 
 * @example
 * // Retrieve a single model by name
 * const { model: CustomerModel } = await getModel<ICustomer>(req, ModelNames.CUSTOMER);
 * const customer = await CustomerModel.findById(customerId);
 * 
 * @example
 * // Disable caching for model retrieval
 * const { model: BusinessModel } = await getModel<IBusiness>(req, ModelNames.BUSINESS, { cache: false });
 * const business = await BusinessModel.findOne({ slug: 'my-company' });
 */
export async function getModel<T extends ExtendedDocument = ExtendedDocument>(
  req: Request,
  modelName: string,
  options: CacheOptions = {}
): Promise<SingleModelResult<T>> {
  const result = await getModels<T>(req, modelName, options);
  
  return {
    model: result.models as mongooseModel<T>,
    missing: result.missing,
    businessObjId: result.businessObjId
  };
}