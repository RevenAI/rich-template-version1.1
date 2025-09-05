import { Request } from 'express';
import { Model } from 'mongoose';
import { UserRole } from '@/types/users/IUsers.type';
import { getBusinessModels, CacheOptions, ModelResult } from '@/models/BusinessModels.model';
import { AppError } from '@/utils/tools/appError';
import { userRoles } from '@/lib/userRoles';
import { ModelNames } from '@/models/dbModels';
import { getSystemModels } from '@/models/SYSTEM-DB/helpers/getSystemModels';
import { __debug } from '@/config/others/debuggingConfig';
import { simpleLogger } from '@/utils/helpers/simpleLogger';

const ROLE = 'role';

const ADMIN = userRoles.ADMIN;
const BUSINESS_OWNER = userRoles.BUSINESS_OWNER;
const CUSTOMER = userRoles.CUSTOMER;
const STAFF = userRoles.STAFF;
const MANAGER = userRoles.MANAGER;
const USER = userRoles.USER;

type RoleModelMap = {
  modelName: string;
  filterField?: string;
};

type ModelRequest = {
  name: string;
  filter?: Record<string, unknown>;
};

type UserModelResult<T extends Record<string, unknown> = Record<string, unknown>> = ModelResult<T> & {
  // Additional properties can be added here as needed
};

const ROLE_MODEL_MAP: Record<UserRole, RoleModelMap> = {
  [BUSINESS_OWNER]: { 
    modelName: ModelNames.BUSINESS_OWNER,
    filterField: ROLE 
  },
  [MANAGER]: {
    modelName: ModelNames.STAFF, //no manager model so return staff model for manager role
    filterField: ROLE
  },
  [CUSTOMER]: { 
    modelName: ModelNames.CUSTOMER,
    filterField: ROLE
  },
  [STAFF]: { 
    modelName: ModelNames.STAFF,
    filterField: ROLE
  },
  [ADMIN]: { 
    modelName: ModelNames.ADMIN,
    filterField: ROLE 
  },
  [USER]: { 
    modelName: ModelNames.USER
  }
};

/**
 * Retrieves user models based on specified roles with optional caching.
 * Each role now maps directly to its own collection (BusinessOwner, Customer, Staff, etc.)
 * 
 * @template T - The type of the Mongoose model documents (defaults to Record<string, unknown>)
 * @param {Request} req - Express request object containing:
 *              - `businessContext`: { id: string } - Current business/tenant identifier
 *              - `businessDb`: Mongoose Connection - Tenant-specific database connection
 * @param {UserRole | UserRole[]} roles - Single role or array of roles to get models for
 * @param {CacheOptions} [options={}] - Optional caching configuration:
 *              - `allowPartial`: Return available models even if some are missing
 *              - `ignoreCache`: Bypass Redis and memory caching
 * @returns {Promise<UserModelResult<T>>} Promise resolving to:
 *              - `models`: Requested model(s)
 *              - `missing`: Names of models that couldn't be resolved
 *              - `businessObjId`: Tenant's MongoDB ObjectId
 * @throws {AppError} Possible errors:
 *              - 400: Invalid input parameters or unsupported role
 *              - 401: Missing business context
 *              - 404: Business not found
 *              - 500: Database connection issues
 *              - 500: Missing models in strict mode (when allowPartial=false)
 *
 * @example <caption>Get BusinessOwner model</caption>
 * const { models: ownerModel } = await getUserModels(req, userRoles.BUSINESS_OWNER);
 * const owners = await ownerModel.find().lean();
 *
 * @example <caption>Get multiple role models</caption>
 * const { models } = await getUserModels(req, [userRoles.STAFF, userRoles.CUSTOMER]);
 * const staffModel = models[userRoles.STAFF];
 * const customerModel = models[userRoles.CUSTOMER];
 */
const getUserModels = async <T extends Record<string, unknown> = Record<string, unknown>>(
  req: Request,
  roles: UserRole | UserRole[],
  options: CacheOptions = {}
): Promise<UserModelResult<T>> => {
  if (!req?.businessContext?.id) {
    throw AppError.BadRequest('Missing business context');
  }

  const businessSlug = req.businessContext.id;
  const roleArray = Array.isArray(roles) ? roles : [roles];
  
  if (roleArray.length === 0) {
    throw AppError.BadRequest('At least one role must be specified');
  }

  // Debugging business lookup
  simpleLogger.debug('[getUserModels] Looking up business:', {businessSlug});
  const Business = getSystemModels(ModelNames.BUSINESS);
  const business = await Business.findOne({ slug: businessSlug })
    .select('_id')
    .lean();
  if (!business) {
    throw AppError.NotFound('Business not found');
  }

  // Debugging business model
simpleLogger.debug('[getUserModels] Business model debug:', {
    modelName: Business?.modelName,
    isFunction: typeof Business === 'function',
    hasFindMethod: typeof Business?.find === 'function',
    prototypeType: Object.prototype.toString.call(Business),
  });

  // Build model requests - each role now maps to its own collection
  const modelRequests: ModelRequest[] = roleArray.map(role => {
    const config = ROLE_MODEL_MAP[role];
    if (!config) {
      throw AppError.BadRequest(`Unsupported role: ${role}`);
    }

    return {
      name: config.modelName,
      ...(config.filterField && { filter: { [config.filterField]: role } }),
    };
  });

  // Get unique model names to avoid duplicate requests
  const modelNames = [...new Set(modelRequests.map(r => r.name))];

  // Get models from business database
  const { models: rawModels, missing, businessObjId } = await getBusinessModels<T>(
    req,
    modelNames,
    options
  );

  // Debugging returned models
  console.log('[getUserModels] Returned from getBusinessModels:', {
    rawModels: rawModels ? 'Received models' : 'No models returned',
    missing,
    businessObjId,
  });

  // Process models based on request type
  if (Array.isArray(roles)) {
    // Multiple roles case
    const modelsMap = rawModels as Record<string, Model<T>>;
    const models = roleArray.reduce((acc, role) => {
      const config = ROLE_MODEL_MAP[role];
      const model = modelsMap[config.modelName];

      if (!model) {
        throw AppError.InternalServerError(
          `Failed to resolve model for role: ${role}`
        );
      }

      acc[role] = model;
      return acc;
    }, {} as Record<UserRole, Model<T>>);

    return { models, missing, businessObjId };
  } else {
    // Single role case
   // const role = roleArray[0];
   // const config = ROLE_MODEL_MAP[role];
   // const singleModel = rawModels as Model<T>;

    const role = roleArray[0];
    const config = ROLE_MODEL_MAP[role];
    const modelMap = rawModels as Record<string, Model<T>>;
    const singleModel = modelMap[config.modelName];

    if (!singleModel || typeof singleModel.find !== 'function') {
      throw AppError.BadRequest(
        `Invalid model returned for role ${role}. Expected Mongoose model but got: ${typeof singleModel}`
      );
    }

    // Debugging resolved model
    console.debug('[getUserModels] After - Resolved single model:', {
      modelName: singleModel?.modelName,
      isFunction: typeof singleModel === 'function',
      hasFindMethod: typeof singleModel?.find === 'function',
      prototypeType: Object.prototype.toString.call(singleModel),
      ActualUserModel: singleModel
    });

    return {
      models: singleModel,
      missing,
      businessObjId
    };
  }
};

export {
  getUserModels,
  type UserModelResult,
  type CacheOptions,
  type RoleModelMap
};