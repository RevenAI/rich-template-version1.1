import crypto from 'crypto';
import { ClientSession, HydratedDocument, Document, Types, Model} from 'mongoose';
import { AppError } from '@/utils/tools/appError';
import { userStatus } from '@/lib/common.lib';
import { getModel } from '@/models/getModels';
import { ModelNames } from '@/models/dbModels';
import { StatusChangeParams, UserSnapshot, UserStatusParams } from '@/types/users/user.type';
import { IUserStatusHistory } from '@/models/users/UserStatusHistory.schema';
import { logEnvBasedMsg } from '../logEnvBasedMsg.helper';
import config from '@/config/appConfig';
import { AuthUser, IAdmin, UserRole } from '@/types/users/IUsers.type';
import { userRoles } from '@/lib/userRoles';
import { getUserModels } from '@/models/users/getUserModels';
import { Request } from 'express';
import { toObjectId } from '@/utils/tools/idConverter';
import { ICustomer } from '@/types/users/IUsers.type';
import { IStaff } from '@/types/users/IUsers.type';
import { IBusinessOwner } from '@/types/users/IUsers.type';
import { conversationOrigin, defaultUserValues, Gender } from "@/lib/common.lib";
import { validators } from "@/utils/helpers/validators/validators.helper";
import { hashPassword } from '../validations.helper';

export interface FindUserParams {
  phone?: string;
  email?: string;
  userId?: Types.ObjectId;
}

// Create a type that satisfies Record<string, unknown> constraint
type UserModelType = (IBusinessOwner | ICustomer | IStaff | IAdmin) & Record<string, unknown>;

export interface FindUserResult {
  user: UserModelType | null;
  model: Model<any> | null;
  role: UserRole | null;
}

export type IUserStatusHistoryDoc = HydratedDocument<IUserStatusHistory> & Record<string, unknown>;

// Constants
const SUPPORT_LINE = config.system_services.support_email;

export class UserTools {
  
  /**
 * Normalizes a user role to a single string value.
 * Converts an array of roles to its first element.
 *
 * @param role - A single role string or an array of roles.
 * @returns The normalized role as a string.
 */
  private normalizeRole(role: string | string[]): string {
    return Array.isArray(role) ? role[0] : role;
  }

  /**
 * Generates a standardized snapshot of a user's key details,
 * used for historical tracking in status changes.
 *
 * @param user - The user object containing relevant profile fields.
 * @returns A formatted user snapshot object.
 */
  private getUserSnapshot(user: any): UserSnapshot { 
    return {
      id: user._id,
      username: user.username,
      email: user.email,
      fullName: `${user.firstName} ${user.surname}`,
      role: this.normalizeRole(user.role),
     // department: user.department?.toString(),
     // classLevels: user.classLevels?.toString(),
      lastActivity: user.lastLogin,
      accountCreated: user.createdAt,
      systemInfo: {
        status: {
          isSuspended: user.isSuspended,
          isBlocked: user.isBlocked
        },
        lastUpdated: new Date()
      }
    };
  }

 /**
 * Records a user's status change event into the audit trail.
 * Creates a new `UserStatusHistory` document with snapshot, reason, and metadata.
 *
 * @param params - Parameters describing the status change, including actor, action type, and reason.
 * @param session - Optional MongoDB session for transactional integrity.
 * @returns A Promise resolving to the created UserStatusHistory document.
 * @throws {AppError.BadRequest} If required parameters are missing or invalid.
 * @throws {AppError.Unauthorized} If the action is performed without authentication.
 * @throws {AppError.InternalServerError} If the status history model fails to load.
 */
  public async recordUserStatusChange(
    params: StatusChangeParams,
    session: ClientSession | null = null
  ): Promise<IUserStatusHistoryDoc> {
 // ): Promise<UserStatusRecord> {
    const {
      userId,
      userType,
      actionType,
      req,
      previousStatus = {},
      userSnapshot = {} as UserSnapshot,
      reason,
      notes,
      effectiveDate = new Date(),
      expirationDate,
      supportingDocuments = []
    } = params;

    // Validate critical parameters
    if (!userId || !userType || !actionType || !req) {
      throw AppError.BadRequest('Missing required parameters for status change recording');
    }

    if (!req.user?._id) {
      throw AppError.Unauthorized('Authentication required for status changes');
    }

    // Validate actionType is one of the expected values
    const validActionTypes = [
      userStatus.serious.SUSPENSION,
      userStatus.critical.BLOCK,
      userStatus.critical.DELETION,
      userStatus.forgive.RESTORATION
    ] as const;

    if (!validActionTypes.includes(actionType as any)) {
      throw AppError.BadRequest('Invalid action type');
    }

    // Validate reason for serious actions
    const seriousActions = [
      userStatus.serious.SUSPENSION, 
      userStatus.critical.BLOCK, 
      userStatus.critical.DELETION
    ];
    
    if (seriousActions.includes(actionType as any)) {
      if (!reason || typeof reason !== 'string' || reason.trim().length < 10) {
        throw AppError.BadRequest('Detailed reason (min 10 chars) is required for this action type');
      }
    }

    // Get multi-tenant aware model - properly typed
    const { model: UserStatusHistory, businessObjId } = await getModel<IUserStatusHistoryDoc>(
      req,
      ModelNames.USER_STATUS_HISTORY
    );

    // Type guard to ensure we have a Model instance
    if (!(UserStatusHistory instanceof Model)) {
      throw AppError.InternalServerError('Failed to initialize UserStatusHistory model');
    }

    // Determine if action is reversible
    const reversibleActions = [userStatus.serious.SUSPENSION, userStatus.critical.BLOCK];
    const isReversible = reversibleActions.includes(actionType as any);

    // Generate restore token if reversible
    const restoreToken = isReversible ? crypto.randomBytes(32).toString('hex') : undefined;
    const restoreTokenExpires = isReversible
      ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) //30 days
      : undefined;

    // Normalize role (handle both array and string roles)
    const normalizedRole = Array.isArray(req.user.role) ? req.user.role[0] : req.user.role;

    // Prepare status record
    const ModelInstance = UserStatusHistory as Model<IUserStatusHistoryDoc>;
    const statusRecord = new ModelInstance({
      userId,
      userType,
      business: businessObjId,
      actionType,
      previousStatus: {
        isSuspended: previousStatus.isSuspended || false,
        isBlocked: previousStatus.isBlocked || false,
        isActive: previousStatus.isActive !== false //Default to true if not specified
      },
      newStatus: {
        isSuspended: actionType === userStatus.serious.SUSPENSION,
        isBlocked: [
          userStatus.critical.BLOCK,
          userStatus.critical.DELETION
        ].includes(actionType as any),
        isActive: actionType === userStatus.forgive.RESTORATION
      },
      effectiveDate,
      expirationDate: actionType === userStatus.serious.SUSPENSION ? expirationDate : undefined,
      userSnapshot: {
        ...userSnapshot,
        id: userSnapshot.id || userId,
        updatedAt: new Date()
      },
      initiatedBy: {
        userId: req.user._id,
        role: normalizedRole,
        ipAddress: req.ip || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown'
      },
      reason: reason?.trim() || 'Not specified',
      notes: notes?.trim(),
      supportingDocuments,
      isReversible,
      restoreToken,
      restoreTokenExpires,
      status: 'completed',
      auditTrail: [`Action initiated at ${new Date().toISOString()}`]
    });

    // Save with optional transaction
    const saveOptions = session ? { session } : {};
    return statusRecord.save(saveOptions);
   //return statusRecord.save(saveOptions).then(doc => doc.toObject());

  }

 /**
 * Applies status changes to a user such as suspension, BLOCK, or restoration.
 * Automatically logs the action in the UserStatusHistory collection.
 *
 * @param userID - ID of the user whose status is being modified.
 * @param businessId - ID of the business (multi-tenant context).
 * @param UserModel - The Mongoose model representing the user.
 * @param isSuspended - Optional flag to toggle suspension status.
 * @param isBlocked - Optional flag to toggle BLOCK status.
 * @param resetStatus - Whether to reset both suspension and BLOCK to active.
 * @param session - Optional MongoDB session for atomic operations.
 * @param userType - Optional label for the user type (default is "User").
 * @param req - Express request object containing user context and metadata.
 * @param reason - Optional reason for the status change.
 * @returns A Promise resolving to the updated user document.
 * @throws {AppError.BadRequest | AppError.NotFound | AppError.Conflict}
 * For invalid input, missing records, or conflicting status combinations.
 */
   public async handleUserStatusChange({
    userID,
    businessId,
    UserModel,
    isSuspended,
    isBlocked,
    resetStatus = false,
    session,
    userType = 'User',
    req,
    reason
  }: UserStatusParams): Promise<Document> {
    // Validate required parameters
    if (!UserModel || typeof UserModel.findOne !== 'function') {
      throw AppError.BadRequest('Missing or invalid mongoose model.');
    }

    if (!userID || !Types.ObjectId.isValid(userID)) {
      throw AppError.BadRequest(`Missing or invalid ${userType.toLowerCase()} ID.`);
    }

    if (!businessId || !Types.ObjectId.isValid(businessId)) {
      throw AppError.BadRequest('Invalid business ID.');
    }

    if (!req || !req.user || !req.ip) {
      throw AppError.BadRequest('Request object with user context is required');
    }

    if (!resetStatus && !reason) {
      throw AppError.BadRequest(`Reason is required for status changes`);
    }

    // Find user with necessary fields
    const user = await UserModel.findOne({ _id: userID, business: businessId })
      .select('isSuspended isBlocked isActive username email firstName surname role department classLevels lastLogin createdAt')
      .session(session);

    if (!user) {
      throw AppError.NotFound(`${userType} not found in the specified business.`);
    }

    // Prepare status record parameters
    const previousStatus = {
      isSuspended: user.isSuspended,
      isBlocked: user.isBlocked,
      isActive: user.isActive
    };

    let statusChanged = false;

    // Handle reset status
    if (resetStatus) {
      if (user.isSuspended || user.isBlocked) {
        user.isSuspended = false;
        user.isBlocked = false;
        statusChanged = true;

        await this.recordUserStatusChange({
          userId: userID,
          userType: userType.toLowerCase(),
          actionType: userStatus.forgive.RESTORATION,
          req,
          previousStatus,
          userSnapshot: this.getUserSnapshot(user),
          reason: reason || 'Account status fully restored by administrator'
        }, session);
      }
    } else {
      // Process suspension if requested
      if (isSuspended !== undefined) {
        // Check for logical conflicts
        if (user.isBlocked && isSuspended) {
          throw AppError.Conflict(
            `${userType} cannot be suspended because they are already Blocked.`
          );
        }

        // Only proceed if status is actually changing
        if (isSuspended !== user.isSuspended) {
          user.isSuspended = isSuspended;
          user.isActive = false; // Set isActive to false on any status change
          statusChanged = true;

          await this.recordUserStatusChange({
            userId: userID,
            userType: userType.toLowerCase(),
            actionType: isSuspended ? userStatus.serious.SUSPENSION : userStatus.forgive.RESTORATION,
            req,
            previousStatus,
            userSnapshot: this.getUserSnapshot(user),
            reason: isSuspended ? reason : 'Suspension lifted by administrator',
            expirationDate: isSuspended ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : undefined
          }, session);
        }
      }

      // Process BLOCK if requested
      if (isBlocked !== undefined) {
        // Check for logical conflicts
        if (user.isSuspended && isBlocked) {
          throw AppError.Conflict(
            `${userType} cannot be Blocked because they are currently suspended.`
          );
        }

        // Only proceed if status is actually changing
        if (isBlocked !== user.isBlocked) {
          user.isBlocked = isBlocked;
          user.isActive = false; // Set isActive to false on any status change
          statusChanged = true;

          await this.recordUserStatusChange({
            userId: userID,
            userType: userType.toLowerCase(),
            actionType: isBlocked ? userStatus.critical.BLOCK : userStatus.forgive.RESTORATION,
            req,
            previousStatus,
            userSnapshot: this.getUserSnapshot(user),
            reason: isBlocked ? reason : 'BLOCK reversed by administrator'
          }, session);
        }
      }
    }

    // Save changes if any modifications were made
    if (statusChanged) {
      await user.save({ session });
    }

    return user;
  }

 /**
 * Checks if a user account is either suspended or Blocked.
 * Throws a forbidden error if either status is active.
 *
 * @param user - Object containing suspension and BLOCK status flags.
 * @throws {AppError.BadRequest} If both `isSuspended` and `isBlocked` are missing.
 * @throws {AppError.Forbidden} If the user is suspended or Blocked.
 */
  public checkUserIsSuspendedOrBlocked(user: {
    isSuspended?: boolean;
    isBlocked?: boolean;
  }): void {
    if (typeof user.isSuspended === 'undefined' && typeof user.isBlocked === 'undefined') {
      throw AppError.BadRequest(logEnvBasedMsg(
        'One of the arguments: isSuspended and isBlocked of user status is required.',
        'Invalid: Missing essential parameters.'
      ));
    }

    if (user.isBlocked) {
      throw AppError.Forbidden('Account permanently Blocked');
    }

    if (user.isSuspended) {
      throw AppError.Forbidden(`Account suspended. Contact ${SUPPORT_LINE}`);
    }
  }

  /**
   * Checks if a role is an admin role
   * @function isAdmin
   * @param {UserRole} role - The user role to check
   * @returns {boolean} True if the role is admin
   */
  public isAdmin = (role: UserRole) => role === userRoles.ADMIN;

  /**
   * Checks if a role is a customer role
   * @function isCustomer
   * @param {UserRole} role - The user role to check
   * @returns {boolean} True if the role is customer
   */
  public isCustomer = (role: UserRole) => role === userRoles.CUSTOMER;

  /**
   * Checks if a role is a staff role
   * @function isStaff
   * @param {UserRole} role - The user role to check
   * @returns {boolean} True if the role is staff
   */
  public isStaff = (role: UserRole) => role === userRoles.STAFF;

  /**
   * Checks if a role is a business owner role
   * @function isBusinessOwner
   * @param {UserRole} role - The user role to check
   * @returns {boolean} True if the role is business owner
   */
  public isBusinessOwner = (role: UserRole) => role === userRoles.BUSINESS_OWNER;

  /**
   * Determines whether the given user (authenticated object or Mongoose document) is a master admin.
   *
   * @param {AuthUser | (Document & AuthUser)} user - The authenticated user or Mongoose document to check.
   * @returns {boolean} `true` if the user has an admin role and `isMaster` is set to `true`, otherwise `false`.
   */
  public isMasterAdmin(user: AuthUser | (Document & AuthUser)): boolean {
    if (!user) return false;

    // Handle both plain objects and documents
    const role = (user as AuthUser).role;
    const isMaster = (user as AuthUser).isMaster;

    return this.isAdmin(role as UserRole) && isMaster === true;
  }

/**
 * Find a user across multiple role-based collections (Business Owner, Customer, Staff).
 *
 * This method automatically fetches the required Mongoose models
 * from the request context using `getUserModels`. 
 * It then searches for the user across all collections in parallel
 * for better performance.
 *
 * @param req - Express request object (must contain business context)
 * @param params - Object containing search parameters
 * @param params.phone - User phone number (optional)
 * @param params.email - User email (optional)
 * @param params.userId - User ID (string or ObjectId) (optional)
 *
 * @returns Object containing the user document, model, and role if found, otherwise null values.
 *
 * @throws {AppError.NotFound} If one or more role-based models cannot be resolved.
 * @throws {AppError.BadRequest} If no search identifiers (phone, email, userId) are provided.
 * @throws {AppError.ServiceUnavailable} If business context is not available.
 *
 * @example
 * ```ts
 * const result = await userService.findUserAcrossCollections(req, {
 *   phone: "+2348012345678",
 * });
 *
 * if (result.user) {
 *   console.log("User found:", result.user);
 *   console.log("Model:", result.model);
 *   console.log("Role:", result.role);
 * } else {
 *   console.log("No matching user found.");
 * }
 * ```
 */
public async findUserAcrossCollections(
  req: Request,
  { phone, email, userId }: FindUserParams
): Promise<FindUserResult> {
  // Validate business context
  if (!req.businessContext || !req.businessDb) {
    throw AppError.ServiceUnavailable('Business service unavailable');
  }

  // 1. Get models for relevant roles
  const { models, missing, businessObjId } = await getUserModels(req, [
    userRoles.BUSINESS_OWNER,
    userRoles.CUSTOMER,
    userRoles.STAFF,
  ]);

  if (missing.length > 0) {
    throw AppError.NotFound(
      `Specific user model not found: ${missing.join(",")}`
    );
  }

  // 2. Build query
  const query: Record<string, any> = { business: businessObjId };
  if (phone) query.phone = phone;
  if (email) query.email = email;
  if (userId) {
    query._id = typeof userId === "string" ? toObjectId(userId) : userId;
  }

  // Check if we have at least one search criteria besides businessObjId
  const hasSearchCriteria = phone || email || userId;
  if (!hasSearchCriteria) {
    throw AppError.BadRequest(
      "At least one identifier (phone, email, or userId) must be provided"
    );
  }

  // 3. Search across all collections in parallel
  const searchPromises = Object.entries(models)
    .filter(([_, model]) => model !== null && model !== undefined)
    .map(async ([role, model]) => {
      const user = await model.findOne(query);
      return { user, model, role: role as UserRole };
    });

  const results = await Promise.all(searchPromises);
  
  // 4. Find the first successful result
  const foundResult = results.find(result => result.user !== null);
  
  if (foundResult) {
    return foundResult;
  }

  // 5. Nothing found → return null values
  return {
    user: null,
    model: null,
    role: null
  };
}

  /**
   * Retrieves an existing user or performs partial registration for a new user
   * Returns the found user (could be Business Owner, Customer, or Staff) or creates a new Customer
   * 
   * Note: This method does not ptovide Admin user - Admin user model is independent in the default database and not in tenant aware detabase
   * 
   * @param {Request} req - Express request object containing business context and database connection
   * @param {string} phone - Phone number to search for or register with
   * @returns {Promise<FindUserResult>} The found or newly created user object with model and role info
   * @throws {AppError} If business context is missing, phone is invalid, or user creation fails
   */
  public async retrieveUserOrDoPartialReg(req: Request, phone: string): Promise<FindUserResult> {
    // Validate business context
    if (!req.businessContext || !req.businessDb) {
      throw AppError.ServiceUnavailable('Business service unavailable');
    }

    // Validate phone parameter
    if (!phone || typeof phone !== 'string' || phone.trim().length === 0) {
      throw AppError.BadRequest('Valid phone number is required');
    }

    // Clean phone number
    const cleanedPhone = validators.validatePhoneNumber(phone.trim());
    
    try {
      // Search for existing user across all collections (Business Owner, Customer, Staff)
      const result = await userTools.findUserAcrossCollections(req, { phone: cleanedPhone });

      // Return user if found (could be any role)
      if (result.user && result.model && result.role) {
        return result;
      }
      
      // If not found, register new user as Customer by default
      const getUserModelsResult = await getUserModels<ICustomer & Record<string, unknown>>(req, userRoles.CUSTOMER);
      
      // Extract the Customer model from the result with proper typing
      let customerModel: Model<ICustomer & Record<string, unknown>> | null = null;
      
      if (typeof getUserModelsResult.models === 'object' && getUserModelsResult.models !== null) {
        // Handle case where models is a record
        customerModel = getUserModelsResult.models[userRoles.CUSTOMER] as Model<ICustomer & Record<string, unknown>> || null;
      } else {
        // Handle case where models is a single model
        customerModel = getUserModelsResult.models as Model<ICustomer & Record<string, unknown>>;
      }
      
      if (!customerModel) {
        throw AppError.NotFound('Customer user model not found');
      }

      // Create minimal customer data with required fields
      const hashedPassword = await hashPassword(defaultUserValues.PASSWORD);
      const customerData: Partial<ICustomer> = {
        firstName: defaultUserValues.FIRST_NAME,
        surname: defaultUserValues.SURNAME, 
        email: defaultUserValues.EMAIL, 
        phone: cleanedPhone, 
        gender: defaultUserValues.GENDER as Gender,
        business: getUserModelsResult.businessObjId,
        password: hashedPassword,
        bio: defaultUserValues.BIO,
        role: [userRoles.CUSTOMER],
        isVerified: false,
        isSuspended: false,
        isBlocked: false,
        isActive: false,
        lastConversationId: '',
        lastConversationExpiresAt: new Date(),
        lastConversationOrigin: conversationOrigin.USER_INITIATED,
        customerProfile: {
          preferences: {},
          loyaltyPoints: 0
        }
      };

      const newCustomers = await customerModel.create([customerData]);

      // Validate creation was successful
      if (!newCustomers || newCustomers.length === 0 || !newCustomers[0]._id) {
        throw AppError.UnprocessableEntity('Failed to create user');
      }

      // Create a compatible FindUserResult by getting the universal user model
      const universalModelsResult = await getUserModels<UserModelType>(req, [
        userRoles.BUSINESS_OWNER,
        userRoles.CUSTOMER,
        userRoles.STAFF,
      ]);

      let universalModel: Model<UserModelType> | null = null;
      if (typeof universalModelsResult.models === 'object') {
        // Use the customer model from the universal models
        universalModel = universalModelsResult.models[userRoles.CUSTOMER] as Model<UserModelType>;
      }

      // Return the newly created customer with model and role information
      return {
        user: newCustomers[0].toObject() as UserModelType,
        model: universalModel || customerModel as unknown as Model<UserModelType>,
        role: userRoles.CUSTOMER
      };
    } catch (error: any) {
      // Handle specific database errors
      if (error.code === 11000) { // MongoDB duplicate key error
        // Try to find the user again if it was created in a race condition
        try {
          const result = await userTools.findUserAcrossCollections(req, { phone: cleanedPhone });
          if (result.user) {
            return result;
          }
        } catch (lookupError: any) {
          // If the lookup fails, continue with the original error
          console.error('User lookup after duplicate key error failed:', lookupError.message);
        }
        throw AppError.Conflict('User with this phone number already exists');
      }
      
      // Re-throw AppError instances, wrap others
      if (error instanceof AppError) {
        throw error;
      }
      
      throw AppError.InternalServerError(logEnvBasedMsg(
        'Failed to process user registration: ' + error.message, 
        'Failed to process user registration'
      ));
    }
  }

}

const userTools = new UserTools();
export default userTools;
