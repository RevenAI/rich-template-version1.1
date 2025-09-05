import { Model, ClientSession, Document, Types } from 'mongoose';
import { AppError } from '@/utils/tools/appError';
import { formatString, sanitizeString } from '@/utils/helpers/validations.helper';

type EntityModel<T extends Document> = Model<T>;
type QueryModel<T extends Document> = Model<T>;

interface QueryDatabaseWithIndexedEntitiesParams<T extends Document, Q extends Document = Document> {
  entityNameString: string | string[];
  businessId: Types.ObjectId;
  queryField: string;
  EntityModel: EntityModel<T>;
  session?: ClientSession;
  QueryModel?: QueryModel<Q>;
  fieldToSearch?: string;
  exactMatch?: boolean;
}

class DatabaseTools {
 
    /**
   * Queries the database for entities within a business context with comprehensive checks.
   *
   * This utility is useful when you want to:
   * - Look up one or more entities (e.g., categories, products, roles) by name
   * - Restrict the search to a specific business (multi-tenant support)
   * - Optionally check that the entity hasn’t already been used/assigned in another model
   * - Choose between exact or case-insensitive partial match
   * - Run queries with an optional MongoDB session for transaction safety
   *
   * @template T - The main entity document type (e.g., Category, Tag)
   * @template Q - The optional query document type used for assignment checks (e.g., Product)
   *
   * @param {QueryDatabaseWithIndexedEntitiesParams<T, Q>} params - Configuration object
   * @param {string|string[]} params.entityNameString - Name(s) of the entity/entities to query (e.g., "Shoes")
   * @param {Types.ObjectId} params.businessId - Business ID for multi-tenancy scope
   * @param {string} params.queryField - Field to search in EntityModel (e.g., 'name')
   * @param {EntityModel<T>} params.EntityModel - The Mongoose model to query for entities
   * @param {ClientSession} [params.session] - Optional MongoDB session for transactional safety
   * @param {QueryModel<Q>} [params.QueryModel] - Optional secondary model to check assignment (e.g., ProductModel)
   * @param {string} [params.fieldToSearch] - Field in QueryModel to check for prior assignment (e.g., 'category')
   * @param {boolean} [params.exactMatch=false] - Whether to enforce case-sensitive exact match or use regex
   *
   * @returns {Promise<T|T[]>} - Returns the found entity or list of entities, depending on the input
   *
   * @throws {AppError} 400 - If parameters are invalid
   * @throws {AppError} 404 - If entity is not found
   * @throws {AppError} 409 - If entity is already assigned in another document
   *
   * @example <caption>🔍 Basic Use: Query a user by name</caption>
   * const result = await DatabaseTools.queryDatabaseWithIndexedEntities({
   *   entityNameString: 'John Doe',
   *   businessId: new Types.ObjectId(),
   *   queryField: 'name',
   *   EntityModel: UserModel,
   *   exactMatch: true
   * });
   *
   * @example <caption>🧪 Real Use Case: Assign a Product to a Category (if not already assigned)</caption>
   * const category = await DatabaseTools.queryDatabaseWithIndexedEntities({
   *   entityNameString: "Shoes",
   *   businessId: req.businessId,
   *   queryField: "name",
   *   EntityModel: CategoryModel,
   *   QueryModel: ProductModel,
   *   fieldToSearch: "category",
   *   exactMatch: true
   * });
   */
  public async queryDatabaseWithIndexedEntities<T extends Document, Q extends Document = Document>(
    params: QueryDatabaseWithIndexedEntitiesParams<T, Q>
  ): Promise<T | T[]> {
    const { 
      entityNameString,
      businessId,
      queryField,
      EntityModel,
      session = null,
      QueryModel,
      fieldToSearch,
      exactMatch = false
    } = params;

    // Validate required parameters
    if (!entityNameString) {
      throw AppError.BadRequest('Entity name string is required');
    }

    if (!Types.ObjectId.isValid(businessId)) {
      throw AppError.BadRequest('Valid business ID is required');
    }

    if (!queryField || typeof queryField !== 'string') {
      throw AppError.BadRequest('Valid query field is required');
    }

    if (!EntityModel) {
      throw AppError.InternalServerError('Entity model is required');
    }

    const entityNames = Array.isArray(entityNameString) 
      ? entityNameString 
      : [entityNameString];
    
    const results: T[] = [];

    for (const name of entityNames) {
      const sanitizedName = sanitizeString(name.trim());
      const formattedEntityName = formatString(sanitizedName, 3);

      // Build query condition
      const queryCondition = exactMatch
        ? { [queryField]: formattedEntityName }
        : { [queryField]: { $regex: new RegExp(`^${formattedEntityName}$`, 'i') } };

      const query = EntityModel.findOne({
        ...queryCondition,
        business: businessId
      });

      if (session) {
        query.session(session);
      }

      const entity = await query;

      if (!entity) {
        throw AppError.NotFound(
          `"${formattedEntityName}" not found in business records`
        );
      }

      // Check assignment if requested
      if (QueryModel && fieldToSearch) {
        const assignmentQuery = QueryModel.exists({
          [fieldToSearch]: entity._id,
          business: businessId
        });

        if (session) {
          assignmentQuery.session(session);
        }

        if (await assignmentQuery) {
          throw AppError.Conflict(
            `"${formattedEntityName}" is already assigned`
          );
        }
      }

      results.push(entity);
    }

    return results.length === 1 ? results[0] : results;
  }

  
}

export default DatabaseTools;
export const databaseTools = new DatabaseTools();