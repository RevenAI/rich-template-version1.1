import { Request, Response, NextFunction, CookieOptions } from "express";
import { AppError } from "@/utils/tools/appError";
import { IAdmin, IUser, TypeBusinessId, UserRole } from "@/types/users/IUsers.type";
import AuthBaseServices from "@/services/authentication/authBase.service";
import { ModelNames } from "@/models/dbModels";
import { TOKEN_TYPES, TypeUserId } from "@/utils/helpers/jwt.helper";
import { getClientInfo } from "@/utils/tools/getClientInfo";
import { formatString, handleNullRequestBody } from "@/utils/helpers/validations.helper";
import mongoose, { ClientSession, HydratedDocument, Types } from "mongoose";
import config, { isProdMode } from "@/config/appConfig";
import { userStatus, flags, TypeAppSettingsNames } from "@/lib/common.lib";
import { loginSchema } from "@/models/validators/auth/login/login.schema";
import { deleteFromRedis, getFromRedis, setToRedis } from "@/utils/helpers/redis.helper";
import { userRoles } from "@/lib/userRoles";
import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";

//constants
const checkNotCASLauth = flags.checkNotCASLauth;

export interface ILogin {
  email: string;
  password: string;
  rememberMe: boolean;
}

/**
 * Class for handling user authentication (login) operations
 * @extends AuthBaseServices
 */
class AuthenticationServices extends AuthBaseServices {
  /**
   * Creates an instance of AuthenticationServices
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next function
   */
  constructor(req: Request, res: Response, next: NextFunction) {
    super(ModelNames.USER, req, res, next);
  }

/**
 * @description Authenticates a user and generates access/refresh tokens
 *  Default to User role - Since all users are allowed login except in restriction case (block or suspend for example)
 * @async
 * @returns {Promise<void>}
 */
public async authenticateUser<R extends UserRole>(role: R): Promise<void> { 
  let session: ClientSession | null = null;
  
  try {

    this._setRequestContext(this.req, checkNotCASLauth);
    handleNullRequestBody({ reqBody: this.req.body });

    // Validate input
    const validated = await this._validateWithJoi<ILogin>(
      loginSchema, 
      this.req.body,
      {
        context: { userRole: role },
      }
    );
    const { email, password, rememberMe } = validated;

    const permission = this._getPermissionData('', email);
    const slug = (await permission).slug;

    // Start transaction
    session = await this.req.businessDb!.startSession();
    session.startTransaction();

    // Get business and models
    const business = await this._getBusinessBySlug(slug);
    if (!business) {
      throw AppError.NotFound('Business not found or not approved');
    }

    const { models, businessObjId } = await this._getUserModels<IUser>([role]);
    const UserModel = this._resolveModel(models, role);
    this._validateModelContext([UserModel], businessObjId);

    // Find user by email or username
    const user = await UserModel.findOne({ 
      email, 
      business: businessObjId 
  })
                      .session(session)
                      .select('+password +status +isWithdrawn +isActive +isVerified');

    const clientInfo = await getClientInfo({
      headers: this.req.headers as Record<string, string | undefined>,
      socket: this.req.socket
    });
  
    if (!user) {
      await this._logFailedLoginAttempt(clientInfo, email, 'User not found', undefined, businessObjId);
      throw AppError.NotFound('User not found for the provided email');
    }

    // Verify password
    await this._checkPasswordMatch(password, user.password);

    const appSettingsName = formatString(config.settings.appSettingsName, 1) as TypeAppSettingsNames;
    const settings = await this._getAppSettings(appSettingsName);

    // Check if user is already verified (if verification is required)
    if (settings.authentication?.requireEmailVerification && !user.isVerified) {
      await this._logFailedLoginAttempt(clientInfo, email, 'Account not verified', user, businessObjId);
      throw AppError.Forbidden(
        'Your account is not yet verified. Please check your email for verification instructions.'
      );
    }

    // Generate tokens
    const tokens = await this._generateAuthTokens(
      user._id as TypeUserId, 
      role,
      true,
      true
    );

    if (!tokens.accessToken || !tokens.refreshToken) {
      throw AppError.InternalServerError(this._clientEnvBasedMsg(
        "Token generation failed", 
        'Internal server error: Please try again.'
      ));
    }

    // Cache refresh token in Redis
    await this._cacheRefreshTokenToRedis(user, tokens.refreshToken, rememberMe);

    this._setAuthCookies(tokens as { accessToken: string; refreshToken: string }, rememberMe);

    // Update user status to active
    await this._updateUserStatus(user, true, session);

    // Log successful login
    await this._logSuccessfulLogin(clientInfo, user);

    await session.commitTransaction();

    this._sendResponse({
      res: this.res,
      statusCode: 200,
      data: { 
        tokens,
        user: this._sanitizeUserForResponse(user),
        message: 'Login successful'
      }
    });
  } catch (error: any) {
    if (session) await session.abortTransaction();
    this._catchBlockErrors(error, session);
  } finally {
    if (session) await session.endSession();
  }
}

  /**
 * Handles admin login with enhanced security and auditing
 * 
 * @async
 * @returns {Promise<void>}
 * @throws {AppError} When:
 *   - Request body is invalid (HTTP 400)
 *   - Authentication fails (HTTP 401)
 *   - Account not verified (HTTP 403)
 *   - Account blocked/suspended (HTTP 403)
 *   - Token generation fails (HTTP 500)
 *   - Database operations fail (HTTP 503)
 * 
 */
public async authenticateAdminUser(): Promise<void> {
  const adminRole = userRoles.ADMIN;
  let session: ClientSession | null = null;

  try {
    // Validate request body presence
    handleNullRequestBody({ reqBody: this.req.body });

    // Start transaction for audit logging
    session = await mongoose.startSession();
    await session.startTransaction();

    // Validate and sanitize input
    const validated = await this._validateWithJoi<ILogin>(
      loginSchema, 
      this.req.body,
      {
        context: { userRole: adminRole },
      }
    );
    const { email, password, rememberMe } = validated;

    // Get Admin model and validate context
    const { Admin } = getSystemModels([ModelNames.ADMIN]);
    this._validateModelContext([Admin]);

    // Get client information for audit logging
    const clientInfo = await getClientInfo({
      headers: this.req.headers as Record<string, string | undefined>,
      socket: this.req.socket
    });

    // Find admin by email
    const admin = await Admin.findOne({ email }).select('+password +status').session(session);
    if (!admin) {
      throw AppError.NotFound(
        `Admin account not found for email: ${email}`
      );
    }

    //debugging
    console.log('[authenticated services] @ authenticateAdminUser', {
      currentAdmin: admin,
      passwordFromReqBody: password,
      hashedPassword: admin.password,
      currentAdminType: typeof admin,
      passwordFromReqBodyType: typeof password,
      hashedPasswordType: typeof admin.password,
      status: {
        isVerified: admin.isVerified,
        isActive: admin.isActive,
        isBlocked: admin.isBlocked,
        isSuspended: admin.isSuspended,
        status: admin.status,
      }
    })

    // Verify credentials and account status
    await this._checkPasswordMatch(password.toString(), admin.password.toString());
    this._checkUserAccountStatus(admin);
    
    if (!admin.isVerified) {
      throw AppError.Forbidden(
        'Account requires verification. Please contact support.'
      );
    }

    // Generate authentication tokens
    const tokens = await this._generateAuthTokens(
      admin._id as TypeUserId,
      String(admin.role) as UserRole,
      true,
      true
    );

    if (!tokens.accessToken || !tokens.refreshToken) {
      throw AppError.InternalServerError(
        this._clientEnvBasedMsg(
          "Token generation failed", 
          'Authentication service unavailable'
        )
      );
    }

    // Store refresh token and update user status
    await Promise.all([
      this._cacheRefreshTokenToRedis(admin, tokens.refreshToken, rememberMe),
      this._updateUserStatus(admin, true, session),
      this._trackClientInfo(
        admin._id as Types.ObjectId,
        email,
        undefined,
        '',
        { session }
      )
    ]);

    // Set auth cookies and log success
    this._setAuthCookies(tokens, rememberMe);
    await this._logSuccessfulLogin(clientInfo, admin);

    // Commit transaction and respond
    await session.commitTransaction();

    this._sendResponse({
      res: this.res,
      statusCode: 200,
      data: { 
        tokens,
        user: this._sanitizeUserForResponse(admin),
        message: 'Admin login successful'
      }
    });

  } catch (error) {
    await this._handleLoginError(error, session);
  } finally {
    await session?.endSession().catch(() => null);
  }
}

  /**
   * Logs out a user by clearing tokens and updating status
   * @async
   * @returns {Promise<void>}
   */
  public async logoutUser(): Promise<void> {
    let session: ClientSession | null = null;
    
    try {
      this._setRequestContext(this.req, checkNotCASLauth);
      const userId = this.req.user?._id;
      const role = this.req.user?.role as UserRole;

      if (!userId || !role) {
        throw AppError.Unauthorized('No authenticated user found');
      }

      // Start transaction
      session = await this.req.businessDb!.startSession();
      session.startTransaction();

      // Get appropriate model
      const { models, businessObjId } = await this._getUserModels<IUser>([role]);
      const UserModel = this._resolveModel(models, role);
      this._validateModelContext([UserModel], businessObjId); 

      // Find and update user
      const user = await UserModel.findById(userId).session(session);
      if (!user) {
        throw AppError.NotFound('User not found'); 
      }

      // Update status to offline
      await this._updateUserStatus(user, false, session); 

      // Clear tokens from cookies
      this._clearAuthCookies();

      // Clear refresh token from Redis
     // await deleteFromRedis(`refreshToken:${userId.toString()}`);
     await this._deleteRefreshTokenFromRedis(user)

      // Log the logout
      await this._trackClientInfo(
        user._id as Types.ObjectId,
        user.email as string,
        user.business as Types.ObjectId,
        this.req.businessContext?.id.toUpperCase() || '', 
        { action: 'logout' }
      );

      await session.commitTransaction();

      this._sendResponse({
        res: this.res,
        statusCode: 200,
        data: { message: 'Logged out successfully' }
      });
    } catch (error: any) {
      if (session) await session.abortTransaction();
      this._catchBlockErrors(error);
    } finally {
      if (session) await session.endSession();
    }
  }

/**
 * Handles admin logout by clearing authentication tokens and updating status
 * 
 * @async
 * @returns {Promise<void>}
 * @throws {AppError} When:
 *   - No authenticated admin found (HTTP 401)
 *   - Admin record not found (HTTP 404)
 *   - Database operations fail (HTTP 503)
 * 
 * @example
 * // Successful logout
 * await authController.logoutAdmin();
 * 
 * @example
 * // Error handling
 * try {
 *   await authController.logoutAdmin();
 * } catch (error) {
 *   if (error instanceof AppError) {
 *     // Handle specific error cases
 *   }
 * }
 */
public async logoutAdminUser(): Promise<void> {
  let session: ClientSession | null = null;
  
  try {
    // Validate authenticated admin
    const adminId = this.req.user?._id;
    if (!adminId) {
      throw AppError.Unauthorized('No authenticated admin found');
    }

    // Start transaction using default connection
    session = await mongoose.startSession();
    await session.startTransaction();

    // Get Admin model from system models
    const { Admin } = getSystemModels([ModelNames.ADMIN]);
    this._validateModelContext([Admin]);

    // Find and update admin
    const admin = await Admin.findById(adminId).session(session);
    if (!admin) {
      throw AppError.NotFound('Admin account not found');
    }

    // Execute parallel operations
    await Promise.all([
      // Update admin status to offline
      this._updateUserStatus(admin, false, session),
      
      // Clear refresh token from Redis
      this._deleteRefreshTokenFromRedis(admin),
      
      // Log the logout action
      this._trackClientInfo(
        admin._id as Types.ObjectId,
        admin.email as string,
        undefined, // No business context for admin
        'SYSTEM',  // Indicate system-level operation
        { 
          action: 'logout',
          session 
        }
      )
    ]);

    // Clear authentication cookies
    this._clearAuthCookies();

    // Commit transaction and respond
    await session.commitTransaction();

    this._sendResponse({
      res: this.res,
      statusCode: 200,
      data: { 
        message: 'Admin logged out successfully',
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    await this._handleLogoutError(error, session);
  } finally {
    await session?.endSession().catch(() => null);
  }
}

/**
 * Refreshes an access token using a valid refresh token
 * @async 
 * @returns {Promise<void>}
 * @throws {AppError} 401 - If refresh token is invalid, expired or not found in Redis
 * @throws {AppError} 403 - If user account is blocked or suspended
 */
public async refreshToken(): Promise<void> {
  let session: ClientSession | null = null;
  
  try {
    this._setRequestContext(this.req);

    // 1. Get refresh token from cookies
    const refreshToken = this._getRefreshTokenFromRequest()
    if (!refreshToken) {
      throw AppError.Unauthorized('No refresh token provided');
    }

    // 2. Verify refresh token
    const decoded = await this._verifyTokens(
      refreshToken,
      TOKEN_TYPES.REFRESH
    );

    if (!decoded || !decoded.userId || !decoded.role) {
      throw AppError.Unauthorized('Invalid refresh token');
    }

    const { userId, role } = decoded;

    // 3. Start transaction
    session = await this.req.businessDb!.startSession();
    session.startTransaction();

    // 4. Get user model and verify user exists
    const { models } = await this._getUserModels(role as UserRole);
    const UserModel = this._resolveModel(models, role as UserRole);
    
    const user = await UserModel.findById(userId).session(session);
    if (!user) {
      throw AppError.Unauthorized('User associated with this token no longer exists');
    }

    // 5. Check if user is allowed to refresh token
    if (user.isWithdrawn || user.status === userStatus.critical.BLOCK) {
      throw AppError.Forbidden('Your account is blocked. Please contact support.');
    }

    // 6. Verify refresh token exists in Redis
    const redisKey = `refreshToken:${userId.toString()}`;
    const storedRefreshToken = await getFromRedis(redisKey);

    if (!storedRefreshToken || storedRefreshToken !== refreshToken) {
      throw AppError.Unauthorized('Refresh token is invalid or has expired');
    }

    // 7. Generate new tokens
    const tokens = await this._generateAuthTokens(
      userId as TypeUserId,
      role as UserRole,
      true, // include access token
      false // don't generate new refresh token
    );

    if (!tokens.accessToken) {
      throw AppError.InternalServerError('Failed to generate new access token');
    }

    // 8. Update cookies
    this._setAuthCookies(
      { 
        accessToken: tokens.accessToken, 
        refreshToken // keep the same refresh token
      },
      false // default rememberMe
    );

    // 9. Update user status
    await this._updateUserStatus(user, true, session);

    await session.commitTransaction();

    this._sendResponse({
      res: this.res,
      statusCode: 200,
      data: { 
        accessToken: tokens.accessToken,
        message: 'Token refreshed successfully'
      }
    });

  } catch (error: any) {
    // Clear cookies if token verification fails
    if (error instanceof AppError && error.statusCode === 401) {
      this._clearAuthCookies();
    }
    
    if (session) await session.abortTransaction();
    this._catchBlockErrors(error, session);
  } finally {
    if (session) await session.endSession();
  }
}

//=============================================================================================
//  PRIVATE METHODS
//=============================================================================================

/**
 * Updates a user's status (online/offline) and last login timestamp
 * @private
 * @async
 * @param {HydratedDocument<IUser>} user - The user document
 * @param {boolean} [isLogin=true] - Whether this is a login (true) or logout (false)
 * @param {ClientSession} [session] - Optional Mongoose session
 * @returns {Promise<void>}
 */
private async _updateUserStatus(
  user: HydratedDocument<IUser>,
  isLogin: boolean = true,
  session?: ClientSession
): Promise<void> {
  if (!user?.status) {
    throw AppError.InternalServerError('Incorrect update status configurations');
  }

  const newStatus = isLogin ? userStatus.soft.ONLINE : userStatus.soft.OFFLINE;
  user.isActive = isLogin;
  user.status = newStatus;
  if (isLogin) user.lastLogin = new Date();

  await user.save({ session });
}

/**
 * Sets authentication cookies
 * @private
 * @param {{accessToken: string, refreshToken: string}} tokens - The tokens to set
 * @param {boolean} rememberMe - Whether to extend cookie lifetime
 */
private _setAuthCookies(
  tokens: { accessToken?: string; refreshToken?: string }, 
  rememberMe: boolean
): void {
  const accessMaxAgeMs = rememberMe
    ? config.jwtToken.accessExpiresIn.longer
    : config.jwtToken.accessExpiresIn.prod;

  const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: isProdMode,
    sameSite: isProdMode ? 'strict' : 'lax',
    maxAge: accessMaxAgeMs, // in milliseconds
    path: '/',
  };

  // Access token cookie
  this.res.cookie('accessToken', tokens.accessToken, cookieOptions);

  // Refresh token cookie (lives as long as Redis key)
  this.res.cookie('refreshToken', tokens.refreshToken, {
    ...cookieOptions,
    path: config.jwtToken.refreshEndpoint || '/api/v1/auth/refresh'
  });
}  

/**
 * Clears authentication cookies
 * @private
 */
private _clearAuthCookies(): void {
  const clearOptions: CookieOptions = {
    httpOnly: true,
    secure: isProdMode,
    sameSite: isProdMode ? "strict" : "lax",
    path: '/',
    // domain: config.cookie.domain || undefined
  };

  this.res.clearCookie('accessToken', clearOptions);
  this.res.clearCookie('refreshToken', {
    ...clearOptions,
    path: '/api/v1/auth/refresh'
  });
}

/**
 * Sanitizes user object before sending in response
 * @private
 * @param {HydratedDocument<IUser>} user - The user document
 * @returns {Partial<IUser>} Sanitized user object
 */
private _sanitizeUserForResponse(user: HydratedDocument<IUser>): Partial<IUser> {
  const userObj = user.toObject() as Record<string, any>;

  const fieldsToRemove = [
    'password',
    'verificationToken',
    'verificationTokenExpires',
    '__v',
    'isWithdrawn',
    'status'
  ];

  fieldsToRemove.forEach(field => {
    if (userObj[field] !== undefined) {
      delete userObj[field];
    }
  });

  return userObj;
}
  
/**
 * Logs a failed login attempt
 * @private
 * @async
 * @param {Record<string, any>} clientInfo - Client information
 * @param {string} identifier - Email/username used
 * @param {string} reason - Failure reason
 * @param {HydratedDocument<IUser>} [user] - Optional user document if found
 * @param {TypeBusinessId} [businessId] - Optional business ID
 * @returns {Promise<void>}
 */
private async _logFailedLoginAttempt(
  clientInfo: Record<string, any>,
  identifier: string,
  reason: string,
  user?: HydratedDocument<IUser>,
  businessId?: TypeBusinessId
): Promise<void> {
  await this._trackClientInfo(
    user?._id as Types.ObjectId || null,
    identifier.includes('@') ? identifier : '',
    businessId as TypeBusinessId || null,
    this.req.businessContext?.id.toUpperCase() || '',
  );
}

/**
 * Logs a successful login
 * @private
 * @async
 * @param {Record<string, any>} clientInfo - Client information
 * @param {HydratedDocument<IUser>} user - The user document
 * @returns {Promise<void>}
 */
private async _logSuccessfulLogin(
  clientInfo: Record<string, any>,
  user: HydratedDocument<IUser>
): Promise<void> {
  await this._trackClientInfo(
    user._id as Types.ObjectId,
    user.email as string,
    user.business as Types.ObjectId,
    this.req.businessContext?.id.toUpperCase() || '',
  );
}

/**
 * Caches the refresh token in Redis with an appropriate expiration.
 * @private
 * @async
 * @param {IUser} user - The user object (should include _id).
 * @param {string} refreshToken - The JWT refresh token to cache.
 * @param {boolean} rememberMe - Whether to extend the expiration.
 * @throws {AppError} If Redis operation fails
 */
private async _cacheRefreshTokenToRedis(
  user: IUser,
  refreshToken: string,
  rememberMe: boolean
): Promise<void> {
  const redisKey = `refreshToken:${user._id.toString()}`;

  try {
    const refreshExpiresInSeconds = rememberMe
      ? config.jwtToken.refreshExpiresIn.longer
      : config.jwtToken.refreshExpiresIn.prod;

      if (!refreshExpiresInSeconds) {
        throw AppError.UnprocessableEntity('Invalid redis configuration');
      }

    if (!Number.isInteger(refreshExpiresInSeconds) || refreshExpiresInSeconds <= 0) {
      throw AppError.BadRequest('Invalid refresh token expiration value');
    }

    await setToRedis(redisKey, refreshToken, {
      EX: refreshExpiresInSeconds, // Redis expects seconds
    });

  } catch (err: any) {
    throw AppError.InternalServerError(
      `Failed to store refresh token in Redis: ${err.message}`
    );
  }
}

  /**
 * Deletes the cached refresh token from Redis.
 * @private
 * @param {IUser} user - The user object (must include _id).
 * @returns {Promise<void>}
 */
private async _deleteRefreshTokenFromRedis(user: IUser): Promise<void> {
    const redisKey = `refreshToken:${user._id.toString()}`;
  
    try {
      await deleteFromRedis(redisKey);
    } catch (err: any) {
      throw AppError.InternalServerError(`Failed to delete refresh token from Redis ${err.message}`);
    }
  }

  /**
 * Handles login errors with appropriate logging and cleanup
 * 
 * @private
 * @async
 * @param {unknown} error - The caught error
 * @param {ClientSession|null} session - Current MongoDB session
 */
private async _handleLoginError(error: unknown, session: ClientSession | null): Promise<void> {
  try {
    if (session) await session.abortTransaction();
    
    if (error instanceof AppError) {
      throw error; // Re-throw known errors
    }

    const errorMessage = error instanceof Error ? error.message : 'Login processing failed';
    throw AppError.InternalServerError(errorMessage);
  } catch (finalError: any) {
    this._catchBlockErrors(finalError, session);
  }
}

/**
 * Handles logout errors with appropriate cleanup
 * 
 * @private
 * @async
 * @param {unknown} error - The caught error
 * @param {ClientSession|null} session - Current MongoDB session
 */
private async _handleLogoutError(error: unknown, session: ClientSession | null): Promise<void> {
  try {
    // Ensure cookies are cleared even on failure
    this._clearAuthCookies();
    
    if (session) {
      await session.abortTransaction();
    }

    if (error instanceof AppError) {
      throw error; // Re-throw known errors
    }

    throw AppError.ServiceUnavailable(
      'Logout processing failed. Please try again.'
    );
  } catch (finalError: any) {
    this._catchBlockErrors(finalError);
  }
}

/**
 * Validates user account status before allowing login
 * 
 * @private
 * @param {IAdmin} user - The admin user document
 * @throws {AppError} When account is blocked or suspended (HTTP 403)
 * 
 * @example
 * // Usage in login flow
 * this._checkUserAccountStatus(adminUser);
 */
  private _checkUserAccountStatus(user: IAdmin) {
    if (!user?.status) {
      throw AppError.InternalServerError('Incorrect update status configurations');
    }
    
     if (user.status === userStatus.critical.BLOCK) {
      throw AppError.Forbidden('Access denied: Account blocked. Please contact support for help.');
     }

     if (user.status === userStatus.serious.SUSPENSION) {
      throw AppError.Forbidden('Access denied: Account suspended. Please contact support for help.');
     }
  }
    

}

export default AuthenticationServices;


//OLD VERSIONS
  /* 
  private _setAuthCookies(
    tokens: { accessToken: string; refreshToken: string }, 
    rememberMe: boolean
  ): void {
    const maxAge = rememberMe
      ? config.jwtToken.accessExpiresIn.longer 
      : config.jwtToken.accessExpiresIn.prod;

    const cookieOptions: CookieOptions = {
      httpOnly: true,
      secure: isProdMode,
      sameSite: isProdMode ? 'strict' : 'lax',
      maxAge,
      path: '/',
     // domain: config.cookie.domain || undefined
    };
  
    this.res.cookie('accessToken', tokens.accessToken, cookieOptions);
    this.res.cookie('refreshToken', tokens.refreshToken, {
      ...cookieOptions,
      path: '/api/v1/auth/refresh'
    });
  }
   */




/*   private async _cacheRefreshTokenToRedis(
    user: IUser,
    refreshToken: string,
    rememberMe: boolean
  ): Promise<void> {
    const redisKey = `refreshToken:${user._id.toString()}`;
  
    try {
      const refreshExpiresIn = rememberMe
        ? config.jwtToken.refreshExpiresIn.longer 
        : config.jwtToken.refreshExpiresIn.prod;
      
      if (typeof refreshExpiresIn !== 'number') {
        throw AppError.BadRequest('refreshExpiresIn must be a number');
      }
  
      await setToRedis(redisKey, refreshToken, {
        EX: refreshExpiresIn,
        NX: true
      });
    } catch (err: any) {
      throw AppError.InternalServerError(`Failed to store refresh token in Redis: ${err.message}`);
    }
  } */


/* 
private async _updateUserStatus(
  user: HydratedDocument<IUser>,
  isLogin: boolean = true,
  session?: ClientSession
): Promise<void> {
  
  // Validate user object has status property
  if (!user?.status) { 
    throw AppError.InternalServerError('Incorrect update status configurations');
  }

  // Determine the new status value
  const newStatus = isLogin ? userStatus.soft.ONLINE : userStatus.soft.OFFLINE;

  // Prepare update payload
  const updateData: Partial<IUser> = {
    isActive: isLogin, // Set true if logging in, false if logging out
    status: newStatus,
    ...(isLogin && { lastLogin: new Date() }) //Update lastLogin only when logging in
  };

  // Apply update, with session if provided
  const options = session ? { session } : {};
  await user.updateOne(updateData, options);
}

 */