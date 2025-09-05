import AsyncHandler from "express-async-handler";
import { AppError } from "@/utils/tools/appError";
import { hasPermission } from "@/utils/tools/hasPermission";
import { Model, Document, Query, PopulateOptions } from "mongoose";
import { simpleLogger } from "@/utils/helpers/simpleLogger";
import { logEnvBasedMsg } from "@/utils/helpers/logEnvBasedMsg.helper";
import { Request, Response, NextFunction } from "express";
import { isDevMode } from "@/config/appConfig";

/**
 * Options for configuring pagination behavior
 * @typedef {Object} PaginationOptions
 * @property {string[]} [sensitiveFields] - Fields to exclude from results (e.g., passwords)
 * @property {Record<string, any>} [defaultFilters] - Default filter conditions to apply
 * @property {string[]} [exactMatchFields] - Fields that should use exact matching instead of regex
 */
export interface PaginationOptions {
  sensitiveFields?: string[];
  defaultFilters?: Record<string, any>;
  exactMatchFields?: string[];
}

/**
 * Type definition for populate options (single or array of strings or populate config objects)
 */
export type PopulateOption = string | PopulateOptions | (string | PopulateOptions)[];

/**
 * Creates a paginated API endpoint with advanced query capabilities
 * 
 * @template T - Mongoose document type
 * @param {Model<T>} model - Mongoose model to query against
 * @param {string[]} roles - Allowed user roles for this endpoint
 * @param {string[]} filterableFields - Fields that can be filtered via query params
 * @param {PopulateOption} [populate] - Population options for referenced documents
 * @param {PaginationOptions} [options] - Configuration options
 * @returns {import('express').RequestHandler} Express middleware handler
 * 
 * @example
 * // Basic usage:
 * router.get('/users', paginateResponse(UserModel, ['admin'], ['name', 'email']));
 * 
 * @example
 * // With population and options:
 * router.get('/posts', paginateResponse(
 *   PostModel,
 *   ['admin', 'editor'],
 *   ['title', 'status', 'author'],
 *   ['author', 'comments'],
 *   {
 *     sensitiveFields: ['__v', 'internalNotes'],
 *     defaultFilters: { status: 'published' },
 *     exactMatchFields: ['status']
 *   }
 * ));
 * 
 * @example
 * // Client-side query examples:
 * // GET /api/users?page=2&limit=20&sort=-createdAt&name=john&status=active
 * // GET /api/posts?sort=title&status=published&author=507f1f77bcf86cd799439011
 */
export const paginateResponse = <T extends Document>(
  model: Model<T>,
  roles: string[],
  filterableFields: string[],
  populate?: PopulateOption,
  options: PaginationOptions = {
    sensitiveFields: ['__v', 'password', 'createdAt', 'updatedAt', 'username'],
    defaultFilters: {},
    exactMatchFields: []
  }
) => {
  return AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Authorization check 
      if (!req.user || !hasPermission(roles, req.user.role)) {
        throw AppError.Unauthorized('Access denied: Insufficient privileges');
      }

      // Validate model interface
      if (!model || 
          typeof model.find !== 'function' || 
          typeof model.countDocuments !== 'function' ||
          !model.modelName
        ) {
        simpleLogger.debug('[paginateResponse] Invalid model provided:', {
          model,
          type: typeof model,
          hasFind: typeof model.find === 'function',
          hasCount: typeof model.countDocuments === 'function',
          modelName: model?.modelName
        });
        throw AppError.InternalServerError(logEnvBasedMsg(
            'Invalid Mongoose model provided', 
            'Database error: Please try again later or contact support.'));
      }

      // Validate filterable fields
      if (!filterableFields || !Array.isArray(filterableFields)) {
        throw AppError.InternalServerError(logEnvBasedMsg(
          'Filterable fields not given in paginateResponse.', 
          'Something went wrong. Contact support.'
        ));
      }

      // Build base query with default filters
      const filterConditions: Record<string, any> = { ...(options.defaultFilters || {}) };
      let query: Query<T[], T> = model.find(filterConditions);

      // Apply field projection to exclude sensitive fields
      if (options.sensitiveFields?.length) {
        const projection = options.sensitiveFields.reduce((acc: Record<string, number>, field) => {
          acc[field] = 0;
          return acc;
        }, {});
        query = query.select(projection);
      }

      // Parse pagination parameters with validation
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
      const startIndex = (page - 1) * limit;

      // Parse sorting parameters (default to newest first)
      const sortBy = req.query.sort as string || '-createdAt';

      // Apply exact match filters for specified fields
      if (options.exactMatchFields?.length) {
        options.exactMatchFields.forEach(field => {
          if (req.query[field] !== undefined) {
            filterConditions[field] = req.query[field];
          }
        });
      }
      
      // Apply regex filters for non-exact match fields
      filterableFields.forEach(field => {
        const value = req.query[field];
        if (value && typeof value === 'string' && !options.exactMatchFields?.includes(field)) {
          filterConditions[field] = { $regex: value, $options: "i" };
        }
      });

      // Rebuild query with updated filters
      query = model.find(filterConditions);

      // Apply sorting before pagination for better performance
      query = query.sort(sortBy);

      // Get total count of matching documents
      const totalPromise = model.countDocuments(filterConditions);

      // Apply pagination
      query = query.skip(startIndex).limit(limit);

      // Apply population if specified
      if (populate) {
        if (Array.isArray(populate)) {
          query = query.populate(populate);
        } else {
          query = query.populate([populate]);
        }
      }

      // Execute both queries in parallel
      const [results, total] = await Promise.all([query.exec(), totalPromise]);

      // Handle empty results appropriately
      //Note: Uncomment the below block if you prefer returning 
      //empty array instead throwing
    //  if (!results.length) {
    //    const hasFilters = Object.keys(filterConditions).length > (Object.keys(options.defaultFilters || {}).length || 0);
    //    throw AppError.NotFound(hasFilters 
     //     ? 'No records match your search criteria for the input.' 
     //     : 'No records found in the database for the input.');
     // }

      // Handle empty results - return empty array instead of throwing
      //Note: Uncomment the above block if you prefer throwing instead of returning 
      //empty array
      if (!results.length) {
        res.status(200).json({
          status: 'success',
          statusCode: 200,
          message: 'No records found',
          data: [],
          pagination: {
            currentPage: page,
            totalPages: 0,
            totalRecords: 0,
            recordsOnPage: 0,
            limit,
            nextPage: null,
            previousPage: page > 1 ? page - 1 : null
          },
          sort: sortBy,
          filters: Object.keys(filterConditions).length > 1 ? filterConditions : undefined
        });
        return;
      }

      // Prepare comprehensive response
      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Records retrieved successfully',
        data: results,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(total / limit),
          totalRecords: total,
          recordsOnPage: results.length,
          limit,
          nextPage: page < Math.ceil(total / limit) ? page + 1 : null,
          previousPage: page > 1 ? page - 1 : null
        },
        sort: sortBy,
        filters: Object.keys(filterConditions).length > 1 ? filterConditions : undefined
      });

    } catch (error: unknown) {
      if (!(error instanceof AppError)) {
        error = AppError.InternalServerError(
          (error as Error)?.message || 'Failed to retrieve records',
          isDevMode ? (error as Error)?.stack : undefined
        );
      }
      next(error);
    }
  });
};

export default paginateResponse;