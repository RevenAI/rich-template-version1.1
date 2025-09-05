import { Request, Response, NextFunction } from "express";
import { IAdmin, IBusinessOwner, ICustomer, IStaff, UserRole } from "@/types/users/IUsers.type";
import { AppError } from "@/utils/tools/appError";
import { userRoles } from "@/lib/userRoles";
import AuthBaseServices from "@/services/authentication/authBase.service";
import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import { Model, Types } from "mongoose";
import paginateResponse, { PaginationOptions, PopulateOption } from "@/middlewares/global/paginateResponse";
import { ModelNames } from "@/models/dbModels";
import { actions } from "@/services/CASL/authCaslData";
import { __debug } from "@/config/others/debuggingConfig";

const ADMIN = userRoles.ADMIN;
const BUSINESS_OWNER = userRoles.BUSINESS_OWNER;
const MANAGER = userRoles.MANAGER;
const STAFF = userRoles.STAFF;
const CUSTOMER = userRoles.CUSTOMER;
const USER = userRoles.USER;

const ALLOWED_ROLES_FOR_FETCHING = [ADMIN, BUSINESS_OWNER, MANAGER];

type UserInterface = IBusinessOwner | ICustomer | IStaff | IAdmin;

/**
 * @class AuthUserFetching
 * @extends AuthBaseServices
 * @description Service class handling user fetching operations with proper admin/regular user separation
 */
class AuthUserFetching extends AuthBaseServices {
  constructor(req: Request, res: Response, next: NextFunction) {
    super(ModelNames.BUSINESS_OWNER, req, res, next);
  }

  // ==================== PUBLIC METHODS ====================

  /**
   * @method fetchUsers
   * @description Fetches users with pagination and filtering
   * @param {UserRole} role - The role of users to fetch
   * @returns {Promise<void>}
   */
  public async fetchUsers(
    role: UserRole,
  ): Promise<void> {
    try {
      
       const Resource = this.determineSubjectByRole(role); 
      //set authorization
      await this._authorizeRequest({
        requiredRoles: ALLOWED_ROLES_FOR_FETCHING,
        action: actions.READ,
        subject: Resource,
      });

      const { UserModel, defaultFilters, populateOptions } = await this._prepareRegularUserFetchConfig(role);
      const filterableFields = this._getFilterableFieldsForRole(role);
      
      const allowedRoles = ALLOWED_ROLES_FOR_FETCHING
      await this._executeUserFetch(
        UserModel,
        allowedRoles,
        filterableFields,
        populateOptions,
        defaultFilters || {}
      );
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @method fetchAdminUsers
   * @description Fetches admin users with pagination and filtering
   * @returns {Promise<void>}
   */
  public async fetchAdminUsers(
  ): Promise<void> {
    try {

      //set authorization
      await this._authorizeAdminRequest({
        requiredRoles: [ADMIN], 
        checkStatus: false //allow admin user to read only if suspended
      });

      const { UserModel, populateOptions } = this._prepareAdminUserFetchConfig();
      const filterableFields = this._getFilterableFieldsForRole(ADMIN);
      
      const allowedRoles = [ADMIN];
      await this._executeUserFetch(
        UserModel,
        allowedRoles,
        filterableFields,
        populateOptions
      );
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @method fetchUser
   * @description Fetches a single regular user (non-admin) by ID or personal profile of authenticated user
   * @param {UserRole} role - The role of user to fetch
   * @param {Types.ObjectId} userId - The ID of the user to fetch
   * @returns {Promise<void>}
   */
  public async fetchUser(
    role: UserRole,
    userId: Types.ObjectId,
  ): Promise<void> {
    try {
       const Resource = this.determineSubjectByRole(role);
      //set authorization
      await this._authorizeRequest({
        requiredRoles: ALLOWED_ROLES_FOR_FETCHING,
        action: actions.READ,
        subject: Resource,
      });

      const { UserModel, queryFilter, populateOptions } = await this._prepareRegularUserFetchConfig(role, userId);
      if (!queryFilter) {
        throw AppError.BadRequest("Invalid query parameters");
      }
      await this._executeSingleUserFetch(UserModel, queryFilter, populateOptions);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  /**
   * @method fetchAdminUser
   * @description Fetches a single admin user by ID
   * @param {Types.ObjectId} userId - The ID of the admin user to fetch
   * @returns {Promise<void>}
   */
  public async fetchAdminUser(
    userId: Types.ObjectId,
  ): Promise<void> {
    try {
        //set authorization
      await this._authorizeAdminRequest({
        requiredRoles: [ADMIN], 
        checkStatus: false //allow admin user to read only if suspended
      });

      const { UserModel, queryFilter, populateOptions } = this._prepareAdminUserFetchConfig(userId);
      if (!queryFilter) {
        throw AppError.BadRequest("Invalid query parameters");
      }
      await this._executeSingleUserFetch(UserModel, queryFilter, populateOptions);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }

  // ==================== PRIVATE METHODS ====================

  /**
   * @private
   * @method _prepareRegularUserFetchConfig
   * @description Prepares configuration for fetching regular users
   * @param {UserRole} role - The user role
   * @param {Types.ObjectId} [userId] - Optional user ID for single user fetch
   * @returns {Promise<{
   *   UserModel: Model<any>,
   *   defaultFilters?: Record<string, any>,
   *   queryFilter?: Record<string, any>,
   *   populateOptions: PopulateOption[]
   * }>}
   */
  private async _prepareRegularUserFetchConfig(
    role: UserRole,
    userId?: Types.ObjectId
  ): Promise<{
    UserModel: Model<any>;
    defaultFilters?: Record<string, any>;
    queryFilter?: Record<string, any>;
    populateOptions: PopulateOption[];
  }> {
    this.checkRoleDbCompatibility(role as UserRole, this.req);
    const { modelKey } = this._getRoleConfig(role);
    const { models, businessObjId } = await this._getUserModels([role]);
    const UserModel = this._resolveModel(models, modelKey);
    this._validateModelContext([UserModel], businessObjId);

    const populateOptions: PopulateOption[] = [
      { path: 'role', select: 'name permissions' },
      { path: 'business', select: 'name businessId' },
    ];

    if (userId) {
      return {
        UserModel,
        queryFilter: { _id: userId, business: businessObjId },
        populateOptions
      };
    }

    return {
      UserModel,
      defaultFilters: { business: businessObjId },
      populateOptions
    };
  }

  /**
   * @private
   * @method _prepareAdminUserFetchConfig
   * @description Prepares configuration for fetching admin users
   * @param {Types.ObjectId} [userId] - Optional admin user ID for single user fetch
   * @returns {{
   *   UserModel: Model<any>,
   *   queryFilter?: Record<string, any>,
   *   populateOptions: PopulateOption[]
   * }}
   */
  private _prepareAdminUserFetchConfig(
    userId?: Types.ObjectId
  ): {
    UserModel: Model<any>;
    queryFilter?: Record<string, any>;
    populateOptions: PopulateOption[];
  } {
    const { Admin } = getSystemModels([ModelNames.ADMIN]);
    this._validateModelContext([Admin]);
    
    const populateOptions: PopulateOption[] = [];
    
    if (userId) {
      return {
        UserModel: Admin,
        queryFilter: { _id: userId },
        populateOptions
      };
    }

    return {
      UserModel: Admin,
      populateOptions
    };
  }

/**
 * @private
 * @method _executeUserFetch
 * @description Executes the user fetch operation with pagination, sorting, and filtering
 * @param {Model<any>} UserModel - The Mongoose model to use for queries
 * @param {UserRole[]} allowedRoles - Roles permitted to access this endpoint
 * @param {string[]} filterableFields - Fields that can be filtered via query parameters
 * @param {PopulateOption[]} populateOptions - Population options for referenced documents
 * @param {Record<string, any>} [defaultFilters={}] - Default query filters to apply
 * @param {string} [defaultSort='-createdAt'] - Default sort order (MongoDB sort syntax)
 * @returns {Promise<void>}
 * 
 * @example
 * // Basic usage with default sorting by createdAt descending
 * await this._executeUserFetch(
 *   UserModel,
 *   ['admin'],
 *   ['name', 'email'],
 *   ['department']
 * );
 * 
 * @example
 * // With custom default filters and sort
 * await this._executeUserFetch(
 *   UserModel,
 *   ['admin', 'manager'],
 *   ['name', 'status', 'department'],
 *   ['department', 'team'],
 *   { status: 'active' }, // default filters
 *   '-updatedAt' // sort by updatedAt descending
 * );
 * 
 * @example
 * // Client can override sorting via query params:
 * // GET /users?sort=name (ascending by name)
 * // GET /users?sort=-email,createdAt (descending by email, then ascending by createdAt)
 */
private async _executeUserFetch(
  UserModel: Model<any>,
  allowedRoles: UserRole[],
  filterableFields: string[],
  populateOptions: PopulateOption[],
  defaultFilters: Record<string, any> = {},
  defaultSort: string = '-createdAt'
): Promise<void> {
  const paginationOptions: PaginationOptions = {
    sensitiveFields: [
      '__v', 
      'password', 
      'verificationToken', 
      'verificationTokenExpires',
      'passkey',
      'isMaster',
      'masterCode',
    ],
    defaultFilters: {
      ...defaultFilters,
    },
    exactMatchFields: ['_id', 'email', 'phone', 'status']
  };

  // Set default sort if not provided in request
  if (!this.req.query.sort) {
    this.req.query.sort = defaultSort;
  }

  paginateResponse<UserInterface>(
    UserModel,
    allowedRoles,
    filterableFields,
    populateOptions as any,
    paginationOptions
  )(this.req, this.res, this.next);
}

  /**
   * @private
   * @method _executeSingleUserFetch
   * @description Executes a single user fetch operation
   * @param {Model<any>} UserModel - The Mongoose model to use
   * @param {Record<string, any>} queryFilter - The query filters
   * @param {PopulateOption[]} populateOptions - Population options
   * @returns {Promise<void>}
   */
  private async _executeSingleUserFetch(
    UserModel: Model<any>,
    queryFilter: Record<string, any>,
    populateOptions: PopulateOption[]
  ): Promise<void> {
    const sensitiveFields = ['__v', 'password', 'verificationToken', 'verificationTokenExpires', 'passkey'];

    let query = UserModel.findOne(queryFilter)
      .select(sensitiveFields.reduce((acc, field) => ({ ...acc, [field]: 0 }), {}));

    if (populateOptions && populateOptions.length > 0) {
      query = query.populate(populateOptions as any);
    }

    const user = await query.exec();

    if (!user) {
      throw AppError.NotFound(`User not found`);
    }

    this._sendResponse({
      res: this.res,
      statusCode: 200,
      data: {
        user,
        message: 'User retrieved successfully'
      }
    });
  }

  /**
   * @private
   * @method _getRoleConfig
   * @description Gets configuration for a specific user role
   * @param {UserRole} role - The user role
   * @returns {{ modelKey: string }}
   */
  private _getRoleConfig(role: UserRole): { modelKey: string } {
    const roleConfigs = {
      [ADMIN]: { modelKey: ADMIN },
      [BUSINESS_OWNER]: { modelKey: BUSINESS_OWNER },
      [CUSTOMER]: { modelKey: CUSTOMER },
      [STAFF]: { modelKey: STAFF }
    };

    const config = roleConfigs[role as keyof typeof roleConfigs];
    if (!config) {
      throw AppError.BadRequest(`Unsupported role: ${role}`);
    }
    return config;
  }

  /**
   * @private
   * @method _getFilterableFieldsForRole
   * @description Gets filterable fields for a specific user role
   * @param {UserRole} role - The user role
   * @returns {string[]} Array of filterable field names
   */
  private _getFilterableFieldsForRole(role: UserRole): string[] {
    const baseFields = [
      '_id', 'email', 'phone', 'firstName', 'lastName', 
      'status', 'createdAt', 'updatedAt'
    ];

    switch (role) {
      case BUSINESS_OWNER:
        return [...baseFields, 'businessProfile.companyName'];
      case STAFF:
      case MANAGER:
        return [...baseFields, 'position', 'department'];
      case ADMIN:
        return [...baseFields, 'isMaster', 'permissions'];
      default:
        return baseFields;
    }
  }
}

export default AuthUserFetching;