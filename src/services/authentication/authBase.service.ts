import { Request, Response, NextFunction } from "express";
import { AppError } from "@/utils/tools/appError";
import { UserRole, IAdmin, IBusinessOwner, ICustomer, IStaff, AuthUser } from "@/types/users/IUsers.type";
import BaseController from "@/controllers/base/Base.controller";
import { ModelName } from "@/types/business/business.type";
import { AdminAuthorizeRequestOptions, authRequest } from "@/services/global/authRequest.global";
import { AuthorizeRequestOptions } from "@/types/users/user.type";
import { validators } from "@/utils/helpers/validators/validators.helper";
import { generateSecretTokens, TokenType, TypeUserId, verifySecretToken } from "@/utils/helpers/jwt.helper";
import { hashPassword, isPasswordMatch, sanitizeString } from "@/utils/helpers/validations.helper";
import { validateWithJoi, ValidationErrorDetail } from "@/utils/helpers/validateWithJoi.helper";
import { Schema, ValidationOptions } from 'joi';
import { ClientSession, Model, Types } from "mongoose";
import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import { ModelNames } from "@/models/dbModels";
import { getClientInfo } from "@/utils/tools/getClientInfo";
import config from "@/config/appConfig";
import { randomBytes } from 'crypto';
import { userRoles } from "@/lib/userRoles";
import userTools, { FindUserParams } from "@/utils/helpers/others/userTools.helper";

// Constants
const VERIFICATION_TOKEN_EXPIRY_HOURS = 24;
export const ADMIN_MSG_GUIDE = 
          'Visit the documentation to learn about admin registration requirements.';

type UserInterface = IBusinessOwner | ICustomer | IStaff;

/**
 * Abstract base class providing core authentication services and utilities
 * @abstract
 * @class AuthBaseServices
 * @extends BaseController
 * 
 * @description
 * This class serves as the foundation for all authentication-related services,
 * providing common methods for authorization, token generation/verification,
 * and password handling. It should be extended by specific auth service classes.
 */
abstract class AuthBaseServices extends BaseController {
  /** Express request object */
  protected req: Request;
  /** Express response object */
  protected res: Response;
  /** Express next function */
  protected next: NextFunction;
  /** Email verification token expiry time  */
  protected readonly verificationTokenExpiryHours = VERIFICATION_TOKEN_EXPIRY_HOURS;

  /**
   * Creates an instance of AuthBaseServices
   * @param {ModelName} modelName - The name of the model this service handles
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   */
  constructor(modelName: ModelName, req: Request, res: Response, next: NextFunction) {
    super(modelName);
    this.req = req;
    this.res = res;
    this.next = next;
  }

  /**
 * Wrapper method to authorize the current request
 * by delegating to the centralized authorization logic.
 * 
 * Simplifies invoking comprehensive permission checks
 * configured via `AuthorizeRequestOptions` within controller context.
 * 
 * Ensures consistent enforcement of roles, actions, and resource access
 * by reusing the core `_authorizeRequest` implementation.
 * 
 * @protected
 * @param {AuthorizeRequestOptions} options - Configurations for required roles, action, subject, etc.
 * @returns {Promise<void>} Resolves if authorization passes, otherwise throws an error.
 * @throws {AppError} Throws if authorization fails at any validation step.
 * 
 * @example
 * // Authorize that current user can update a User resource as an admin
 * await this._authorizeRequest({
 *   requiredRoles: ['admin'],
 *   action: 'update',
 *   subject: 'User'
 * });
 */
protected async _authorizeRequest(options: AuthorizeRequestOptions): Promise<void> {
  return authRequest._authorizeRequest(options, this.req, this.res, this.next);
}

/**
 * Convenience wrapper for `_authorizeAdminRequest` to simplify usage within controllers.
 *
 * Automatically passes the current `req`, `res`, and `next` context so you only
 * need to provide the `AuthorizeRequestOptions`.
 *
 * @protected
 * @async
 * @param {AuthorizeRequestOptions} options - Authorization configuration options.
 * @param {UserRole[]} [options.requiredRoles=[userRoles.ADMIN]] - Allowed roles for access.
 * @param {boolean} [options.checkStatus=true] - Whether to verify if the user is active and not suspended/blocked.
 *
 * @example
 * // Restrict to Admins only
 * await this._authorizeAdminRequest({});
 *
 * @example
 * // Allow Admins and SuperAdmins, skip status check
 * await this._authorizeAdminRequest({
 *   requiredRoles: [userRoles.ADMIN, userRoles.SUPER_ADMIN],
 *   checkStatus: false
 * });
 */
protected async _authorizeAdminRequest(options: AdminAuthorizeRequestOptions): Promise<void> {
  return authRequest._authorizeAdminRequest(
    this.req,
    this.res,
    this.next,
    options
  );
}

  /**
   * Validates that required fields are present in the request
   * @protected
   * @param {string[]} fields - Array of required field names
   * @returns {void}
   * @throws {AppError} When any required field is missing
   */
  protected _checkRequiredFields(fields: string[]): void {
    return validators.validateRequiredFields(this.req, fields);
  }

  /**
   * Generates authentication tokens (access and/or refresh)
   * @protected
   * @param {TypeUserId} userId - The user identifier
   * @param {UserRole} role - The user's role
   * @param {boolean} withAccess - Whether to generate an access token
   * @param {boolean} withRefresh - Whether to generate a refresh token
   * @returns {Promise<{accessToken?: string, refreshToken?: string}>} Object containing generated tokens
   * 
   * @example
   * const tokens = await this._generateAuthTokens(userId, 'admin', true, true);
   * // Returns { accessToken: '...', refreshToken: '...' }
   */
  protected async _generateAuthTokens(
    userId: TypeUserId, 
    role: UserRole,
    withAccess: boolean = true,
    withRefresh: boolean = true,
  ): Promise<{accessToken?: string, refreshToken?: string}> {
    return await generateSecretTokens(userId, role, withAccess, withRefresh);
  }

  /**
   * Verifies a JWT token and returns its payload
   * @protected
   * @param {string} token - The JWT token to verify
   * @param {TokenType} tokenType - The type of token (ACCESS or REFRESH)
   * @returns {Promise<{id: string, role?: UserRole}>} Decoded token payload
   * @throws {AppError} When token is invalid or expired
   */
  protected async _verifyTokens(
    token: string,
    tokenType: TokenType
  ): Promise<{
    userId: TypeUserId;
    role: UserRole;
    iat: number;
    tokenType?: TokenType;
  }> {
    return verifySecretToken(token, tokenType);
  }

  /**
   * Hashes a plaintext password using bcrypt
   * @protected
   * @param {string} password - The plaintext password to hash
   * @returns {Promise<string>} The hashed password
   * 
   * @example
   * const hashed = await this._hashPassword('password123');
   */
  protected async _hashPassword(password: string): Promise<string> {
    return await hashPassword(password);
  }

  /**
   * Compares a plaintext password with a hashed password
   * @protected
   * @param {string} password - Plaintext password to compare
   * @param {string} hashedPassword - The hashed password to compare against
   * @returns {Promise<boolean>} True if passwords match, false otherwise
   * 
   * @example
   * const isValid = await this._isPasswordMatch('password123', storedHash);
   */
  protected async _checkPasswordMatch(
    password: string,
    hashedPassword: string
  ): Promise<void> {
    if (!await isPasswordMatch(password, hashedPassword)) {
      throw AppError.Unauthorized('Access denied: Invalid password provided');
    }
  }

  /**
 * Validates data against a Joi schema with enhanced options and proper typing
 * @protected
 * @template T - The expected type of the validated data
 * @param {Schema<T>} schema - The Joi schema to validate against
 * @param {unknown} data - The data to validate
 * @param {Object} [options] - Validation options
 * @param {Record<string, any>} [options.context] - Validation context for references
 * @param {ValidationOptions} [options.joiOptions] - Additional Joi options
 * @param {(errors: ValidationErrorDetail[]) => AppError | Promise<AppError>} [options.errorHandler] - Custom error formatter
 * @returns {Promise<T>} The validated and type-safe data
 * @throws {AppError} When validation fails
 * 
 * @example
 * // Basic synchronous validation
 * const validated = await this._validateWithJoi<UserSchema>(userSchema, req.body);
 * 
 * @example
 * // With custom options
 * const validated = await this._validateWithJoi<ProductSchema>(productSchema, input, {
 *   context: { userRole: 'admin' },
 *   joiOptions: { stripUnknown: { arrays: true } }
 * });
 * 
 * @example
 * // With custom error handler
 * const validated = await this._validateWithJoi<OrderSchema>(orderSchema, orderData, {
 *   errorHandler: (errors) => new AppError(400, 'Order validation failed', errors)
 * });
 */
protected async _validateWithJoi<T = any>(
  schema: Schema<T>,
  data: unknown,
  options?: {
    context?: Record<string, any>;
    joiOptions?: ValidationOptions;
    errorHandler?: (errors: ValidationErrorDetail[]) => AppError | Promise<AppError>;
  }
): Promise<T> {
  try {
    return await validateWithJoi<T>({
      schema,
      data,
      context: options?.context,
      joiOptions: options?.joiOptions,
      customErrorHandler: options?.errorHandler
    });
  } catch (error) {
    // Ensure all errors are properly typed AppError instances
    if (error instanceof AppError) {
      throw error;
    }
    throw AppError.InternalServerError('Validation processing failed');
  }
}

/**
 * Wrapper to resolve a Mongoose model using the shared validators tool.
 *
 * @template T - Document type
 * @param models - A Mongoose model or map of models
 * @param key - The key to extract the model from the map
 * @returns The resolved Mongoose model
 *
 * @example
 * const BusinessOwner = this._resolveModel(userModels, userRoles.BUSINESS_OWNER);
 */
protected _resolveModel<T = any, TQueryHelpers = {}, TMethods = {}>(
  models: Model<T, TQueryHelpers, TMethods> | Record<string, Model<T, TQueryHelpers, TMethods>>,
  key: string
): Model<T, TQueryHelpers, TMethods> {
  return validators.resolveModel(models, key);
}

/**
 * Enhanced client info tracking with session support
 * @protected
 * @async
 * @param {Types.ObjectId} userId - User ID
 * @param {string} userEmail - User email
 * @param {Types.ObjectId} businessId - Business ID
 * @param {string} [businessName=''] - Business name
 * @param {Object} [options] - Additional options
 * @param {string} [options.action] - Specific action being tracked
 * @param {ClientSession} [options.session] - Mongoose session
 * @returns {Promise<void>}
 */
protected async _trackClientInfo(
  userId: Types.ObjectId,
  userEmail: string,
  businessId?: Types.ObjectId,
  businessName: string = '',
  options?: {
    action?: string;
    session?: ClientSession;
  }
): Promise<void> {
  try {
    // Fix the type issue with Express Request
    const clientInfo = await getClientInfo({
      headers: this.req.headers as Record<string, string | undefined>,
      socket: this.req.socket
    });

    const { ClientInfo } = getSystemModels([ModelNames.CLIENT_INFO]);
    
    const createOptions = options?.session ? { session: options.session } : {};
        
    const heading = (businessId && businessName)
        ? { id: businessId, name: businessName }
        : { id: undefined, name: config.connection.appName };
        
    await ClientInfo.create([{
      business: heading,
      user: { id: userId, email: userEmail },
      ...(options?.action && { action: options.action }),
      ...clientInfo
    }], createOptions);
  } catch (error) {
    this._debug({
      name: 'Client info tracking failed',
      error
    });
    // Don't throw to avoid breaking main transaction for tracking failure
  }
}

/**
 * Gets refresh token from request (checks cookies, headers, and body)
 * @private
 * @returns {string} The refresh token
 * @throws {AppError} 401 - If no refresh token found
 */
protected _getRefreshTokenFromRequest(): string {
  // 1. Check cookies first 
  if (this.req.cookies?.refreshToken) {
    return this.req.cookies.refreshToken;
  }

  // 2. Check Authorization header 
  const authHeader = this.req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader?.split(' ')[1];
    if (token) return token;
  }

  // 3. Check x-refresh-token header (alternative header)
  if (this.req.headers['x-refresh-token']) {
    const token = Array.isArray(this.req.headers['x-refresh-token'])
      ? this.req.headers['x-refresh-token'][0]
      : this.req.headers['x-refresh-token'];
    if (token) return token;
  }

  // 4. Check request body (least secure, only for specific cases)
  if (this.req.body?.refreshToken) {
    return this.req.body.refreshToken;
  }

  throw AppError.Unauthorized('No refresh token provided');
}
  
/**
 * Generates a random verification token
 * @private
 * @returns {string} Random verification token
 */
protected _generateVerificationToken(): string {
  return randomBytes(32).toString('hex');
}

  /**
   * Gets the user's name based on their role
   * @private
   * @template R - The UserRole type
   * @param {UserInterface} user - User object
   * @param {R} role - User role
   * @returns {string} The user's name (falls back to email if no name available)
   */
  protected _getUserName<R extends UserRole>(user: UserInterface | IAdmin, role: R): string {
    // Ensure we always have a fallback to email which should be required
    const email = user.email || 'Unknown User';
    
    switch (role) {
      case userRoles.BUSINESS_OWNER:
        const bo = user as IBusinessOwner;
        return bo.firstName && bo.surname 
          ? `${bo.firstName} ${bo.surname}`
          : email;

      case userRoles.CUSTOMER:
        const customer = user as ICustomer;
        return customer.firstName || customer.phone || email;

      case userRoles.STAFF:
        const staff = user as IStaff;
        return staff.firstName && staff.surname
          ? `${staff.firstName} ${staff.surname}`
          : email;

      case userRoles.ADMIN:
        const admin = user as IAdmin;
        return admin.firstName && admin.surname
          ? `${admin.firstName} ${admin.surname}`
          : email;

      default:
        return email;
    }
  }

/**
 * Sends an account verification email to a newly registered user.
 *
 * This uses a precompiled Pug template `account-verification.pug` and pushes the job
 * to the email queue for asynchronous delivery.
 *
 * @template R - The user role type extending `UserRole`
 * @param {UserInterface} user - The user object to whom the email will be sent
 * @param {Types.ObjectId} businessId - The ObjectId of the business the user belongs to
 * @param {R} role - The role of the user (e.g., 'customer', 'staff', etc.)
 * 
 * @returns {Promise<void>}
 *
 * @throws {AppError.BadRequest} If user's email is missing.
 *
 * @example
 * await this._sendVerificationEmail(user, businessId, userRoles.CUSTOMER);
 */
protected async _sendVerificationEmail<R extends UserRole>(
  user: UserInterface,
  businessId: Types.ObjectId,
  role: R
): Promise<void> {
  try {
    if (!user.email) {
      throw AppError.BadRequest("User email is required to send verification.");
    }

    const name = this._getUserName(user, role);
    const verificationUrl = `${config.client.frontendUrl}/verify-account?token=${user.verificationToken}&role=${String(user.role)}&businessId=${businessId}`;

    await this._sendMail({
      to: user.email,
      subject: 'Verify Your Account',
      templateName: 'account-verification',
      templateData: {
        name,
        verificationUrl,
        expiryHours: this.verificationTokenExpiryHours,
        appName: config.connection.appName,
        year: new Date().getFullYear(),
        unsubscribeUrl: `${config.client.frontendUrl}/unsubscribe`
      }
    });

  } catch (error: unknown) {
    this._debug({
      name: 'Verification email sending failed:',
      error
    });
  }
}

 /**
 * Validates an admin passkey against system requirements
 * 
 * @private
 * @param {string} passkey - The passkey to validate
 * @returns {string} The sanitized valid passkey
 * @throws {AppError} When:
 *   - Passkey is missing or invalid type (HTTP 400)
 *   - Passkey doesn't match system passkey (HTTP 400)
 *   - Passkey length is incorrect (HTTP 400)
 *   - Passkey suffix doesn't match (HTTP 400)
 * 
 * @example
 * // Valid passkey
 * const validKey = _validateAdminPassKey('correct-passkey-1234');
 * 
 * @example
 * // Invalid passkey
 * try {
 *   _validateAdminPassKey('wrong-key');
 * } catch (error) {
 *   console.error(error.message);
 * }
 */
protected _validateAdminPassKey(passkey: string): string {
  // Input validation
  if (!passkey?.trim()) {
    throw AppError.BadRequest(`Admin passkey is required. ${ADMIN_MSG_GUIDE}`);
  }

  if (typeof passkey !== 'string') {
    throw AppError.BadRequest(`Admin passkey must be a string. ${ADMIN_MSG_GUIDE}`);
  }

  // Config validation (fail fast)
  const {
    adminPassKey: SYSTEM_PASSKEY,
    adminPassKeyLength: REQUIRED_LENGTH,
  } = config.settings;

  if (!SYSTEM_PASSKEY || !REQUIRED_LENGTH) {
    throw AppError.InternalServerError('Admin authentication system misconfigured');
  }

  const EXPECTED_SUFFIX = SYSTEM_PASSKEY.slice(-4);
  const sanitizedPasskey = sanitizeString(passkey);

  // Security validation
  const validationChecks = [
    {
      condition: sanitizedPasskey !== SYSTEM_PASSKEY,
      error: `Admin passkey not recognized. ${ADMIN_MSG_GUIDE}`
    },
    {
      condition: sanitizedPasskey.length !== REQUIRED_LENGTH,
      error: `Passkey must be exactly ${REQUIRED_LENGTH} characters. ${ADMIN_MSG_GUIDE}`
    },
    {
      condition: sanitizedPasskey.slice(-4) !== EXPECTED_SUFFIX,
      error: `Invalid passkey format. ${ADMIN_MSG_GUIDE}`
    }
  ];

  for (const check of validationChecks) {
    if (check.condition) {
      throw AppError.BadRequest(check.error);
    }
  }

  return sanitizedPasskey;
}

/**
 * Validates, sanitizes, and generates a combined Master Admin Code.
 *
 * This method:
 *  - Ensures the provided master code is a valid string
 *  - Sanitizes the input to prevent unsafe characters
 *  - Validates that it matches the configured master admin key and required length
 *  - Appends the system pass key to form the final master code
 *  - Verifies the final combined master code length
 *
 * @protected
 * @param {string} masterKey - The master admin key to validate and process.
 * @throws {AppError.BadRequest} If the provided master key is missing, invalid, or fails validation checks.
 * @throws {AppError.InternalServerError} If authentication settings are missing/misconfigured, 
 *                                        or if the generated code fails final length validation.
 * @returns {string} The fully validated and generated master code.
 */
protected _generateMasterCode(masterKey: string): string {
  if (!masterKey || typeof masterKey !== 'string') {
    throw AppError.BadRequest('Missing or invalid master code provided');
  }

  const sanitizedMasterCode = sanitizeString(masterKey);
  const {
    masterAdminKey: MASTER_KEY,
    masterAdminKeyLength: KEY_REQUIRED_LENGTH,
    adminPassKey: SYSTEM_PASSKEY,
    adminPassKeyLength: PASSKEY_REQUIRED_LENGTH,
  } = config.settings;

  const MASTER_CODE_LENGTH = PASSKEY_REQUIRED_LENGTH + KEY_REQUIRED_LENGTH;

  if (!MASTER_KEY || !KEY_REQUIRED_LENGTH || !SYSTEM_PASSKEY || !PASSKEY_REQUIRED_LENGTH) {
    throw AppError.InternalServerError('Master admin authentication system misconfigured');
  }

  const validationChecks = [
    {
      condition: sanitizedMasterCode.length !== KEY_REQUIRED_LENGTH,
      error: `Master admin code must be exactly ${KEY_REQUIRED_LENGTH} characters. ${ADMIN_MSG_GUIDE}`,
    },
    {
      condition: sanitizedMasterCode !== MASTER_KEY,
      error: `Master admin code not recognized. ${ADMIN_MSG_GUIDE}`,
    },
  ];

  for (const check of validationChecks) {
    if (check.condition) {
      throw AppError.BadRequest(check.error);
    }
  }

  const MASTER_CODE = `${sanitizedMasterCode}${SYSTEM_PASSKEY}`;
  if (MASTER_CODE.length !== MASTER_CODE_LENGTH) {
    throw AppError.InternalServerError('Invalid master code generated. Please contact support');
  }

  return MASTER_CODE;
}

/**
 * Marks an admin as a master admin and persists the change.
 *
 * ⚠️ **Warning:** This method does **not** validate the provided master code.
 * It must be validated beforehand (e.g., using `_generateMasterCode` or another
 * secure validation method) before being passed here.
 *
 * This method:
 *  - Validates that the admin document exists
 *  - Sets `isMaster` to `true` if a validated master code is provided
 *  - Saves the change in the database, optionally within a transaction
 *
 * @protected
 * @async
 * @param {IAdmin} admin - The admin document to update.
 * @param {string} validatedMasterCode - The already-validated master code.
 * @param {ClientSession} [session] - Optional MongoDB transaction session.
 * @throws {AppError.BadRequest} If the admin object is missing.
 * @throws {AppError.InternalServerError} If saving fails.
 * @returns {Promise<void>}
 */
protected async createMasterAdminOrReject(
  admin: IAdmin,
  validatedMasterCode: string,
  session?: ClientSession
): Promise<void> {
  if (!admin) {
    throw AppError.BadRequest('Admin user object is required');
  }

  if (validatedMasterCode) {
    admin.masterCode = validatedMasterCode;
    admin.isMaster = true;
  }

  const savedAdmin = await admin.save({ session });

  if (!savedAdmin || !savedAdmin._id) {
    throw AppError.InternalServerError('Failed to save admin changes');
  }
}

/**
   * Check for existing users across multiple role-based collections
   * (e.g., Admin, Business Owner, Customer, Staff) to prevent duplicates.
   *
   * Uses {@link userTools.findUserAcrossCollections} internally.
   *
   * @protected
   * @param params - Search criteria for duplicate detection
   * @param params.phone - Phone number to check (optional)
   * @param params.email - Email address to check (optional)
   * @param params.userId - Specific user `_id` to check (optional)
   *
   * @returns The found user document if a duplicate exists, otherwise `null`.
   *
   * @throws {AppError.NotFound} If business context is missing in the request.
   * @throws {AppError.Conflict} If a duplicate user is found
   * 
   * @example
   * ```ts
   * const duplicate = await this.checkCrossDbDuplicates({
   *   phone: "+2348012345678",
   *   email: "test@example.com",
   * });
   *
   * if (duplicate) {
   *   throw AppError.BadRequest("Duplicate user found");
   * }
   * ```
   */
  protected async checkCrossDbDuplicates({
    phone,
    email,
    userId,
  }: FindUserParams 
  ) {
    if (!this.req.businessContext) {
      throw AppError.NotFound("Business context not found");
    }

    const result = await userTools.findUserAcrossCollections(this.req, {
      phone,
      email,
      userId,
    });

    const duplicateUser = result.user;
    if (duplicateUser) {
      throw AppError.Conflict(`User already registered as ${String(duplicateUser.role).toUpperCase()}`);
    }
  }

}

export default AuthBaseServices;