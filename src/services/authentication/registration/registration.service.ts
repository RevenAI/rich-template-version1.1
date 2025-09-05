import { IAdmin, IBusinessOwner, ICustomer, IStaff, TypeBusinessId, UserRole } from "@/types/users/IUsers.type";
import { AppError } from "@/utils/tools/appError";
import { userRoles } from "@/lib/userRoles";
import AuthBaseServices, { ADMIN_MSG_GUIDE } from "@/services/authentication/authBase.service";
import { ModelNames } from "@/models/dbModels";
import { NextFunction, Request, Response } from "express";
import { formatString, handleNullRequestBody } from "@/utils/helpers/validations.helper";
import mongoose, { ClientSession, Model, Types } from "mongoose";
import { validators } from "@/utils/helpers/validators/validators.helper";
import { flags, userStatus } from "@/lib/common.lib";
import config from "@/config/appConfig";
import { ObjectSchema } from "joi";
import { businessOwnerRegistrationSchema } from '@/models/validators/auth/registration/businessOwner.schema';
import { customerRegistrationSchema } from '@/models/validators/auth/registration/customer.schema';
import { staffRegistrationSchema } from '@/models/validators/auth/registration/staff.schema';
import { IRegPermit } from "@/models/SYSTEM-DB/RegPermit.model";
import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import { adminRegistrationSchema } from "@/models/validators/auth/registration/admin.schema";

// Constants
const VERIFICATION_TOKEN_EXPIRY_HOURS = 24;

const fetchSettings = flags.fetchSettings;
const checkNotCASLauth = flags.checkNotCASLauth;

type UserInterface = IBusinessOwner | ICustomer | IStaff;

interface UserRoleConfig<T extends UserInterface> {
  schema: ObjectSchema<T>;
  modelKey: string;
  interface: T;
}

/**
 * @class RegistrationServices
 * @extends AuthBaseServices
 * @description Service class handling user registration and verification processes
 * 
 * Features:
 * - Supports multiple user roles (BusinessOwner, Customer, Staff, etc.)
 * - Handles both passkey and permission-based registration
 * - Manages email verification flow
 * - Ensures data consistency with transactions
 */
class RegistrationServices extends AuthBaseServices {
  private readonly roleConfigs = {
    [userRoles.BUSINESS_OWNER]: {
      schema: businessOwnerRegistrationSchema as ObjectSchema<IBusinessOwner>,
      modelKey: userRoles.BUSINESS_OWNER,
      interface: {} as IBusinessOwner
    },
    [userRoles.CUSTOMER]: {
      schema: customerRegistrationSchema as ObjectSchema<ICustomer>,
      modelKey: userRoles.CUSTOMER,
      interface: {} as ICustomer
    },
    [userRoles.STAFF]: {
      schema: staffRegistrationSchema as ObjectSchema<IStaff>,
      modelKey: userRoles.STAFF,
      interface: {} as IStaff
    },
    [userRoles.ADMIN]: {
      schema: adminRegistrationSchema as ObjectSchema<IAdmin>,
      modelKey: userRoles.ADMIN,
      interface: {} as IBusinessOwner
    },
    [userRoles.MANAGER]: {
      schema: staffRegistrationSchema as ObjectSchema<IStaff>, //defual manager schema to staff
      modelKey: userRoles.MANAGER,
      interface: {} as IBusinessOwner
    },
    [userRoles.USER]: {
      schema: customerRegistrationSchema as ObjectSchema<ICustomer>, //default any user to customer
      modelKey: userRoles.USER,
      interface: {} as ICustomer
    }
  } as const;

  constructor(req: Request, res: Response, next: NextFunction) {
    super(ModelNames.BUSINESS_OWNER, req, res, next);
  }

  /**
   * @method registerUser
   * @description Registers a new user with the specified role
   * @template R - The UserRole type
   * @param {R} role - The role of the user to register
   * @returns {Promise<void>}
   * 
   * Registration Rules:
   * 1. If allowPassKey=true, user can register with passkey OR email permission
   * 2. If allowPassKey=false, only email permission is allowed
   * 3. Passkey registration bypasses permission checks
   * 4. Successful verification sets isVerified=true and updates permission
   */
  public async registerUser<R extends UserRole>(role: R): Promise<void> {
    let session: ClientSession | null = null;
    let systemSession: ClientSession | null = null;
    let regPerm: IRegPermit | null = null;
    const isBusinessOwner = role === userRoles.BUSINESS_OWNER;

    try {
      // Initialize context and validate request
      this._setRequestContext(this.req, checkNotCASLauth);
      handleNullRequestBody({ reqBody: this.req.body });

      // Start database transactions
      session = await this.req.businessDb!.startSession();
      systemSession = await mongoose.startSession();
      await Promise.all([
        session.startTransaction(),  
        systemSession.startTransaction()
      ]);

      // Get role configuration and validate input
      const { schema, modelKey, interface: roleInterface } = this._getRoleConfig(role); 
      const validated = await this._validateWithJoi(
        schema, 
        this.req.body,
        { 
        context: { userRole: role }
        }
    );
      const { email, password, passkey, ...rest } = validated; 
      const phone = validators.validatePhoneNumber(rest.phone as string);

      // Check business settings and passkey configuration
      const { doc: settingsDoc } = await this._getBusinessSettings(fetchSettings);
      const allowPassKey = settingsDoc?.authentication?.allowPassKey ?? false;

      // Get system models for permission handling
      const { Business, RegPermit } = getSystemModels([
        ModelNames.BUSINESS,
        ModelNames.REG_PERMIT,
      ]);

      // Handle passkey registration flow
      if (passkey) { 
        if (!allowPassKey) {
          throw AppError.Forbidden('Passkey registration is currently disabled');
        }

        if (isBusinessOwner) {
          throw AppError.UnprocessableEntity('Passkey registration is not permitted for business owner');
        }

        const business = await Business.findOne({
          $or: [{ customerPassKey: passkey }, { staffPassKey: passkey }]
        }).session(systemSession);

        if (!business) {
          throw AppError.Forbidden('Invalid passkey provided');
        }

        // Create permission record for passkey user
        [regPerm] = await RegPermit.create([{
          email,
          phone: business.phone, //must be business phone and not the user phone number
          role,
          slug: business.slug,
          settingsName: config.settings.appSettingsName,
          hasRegistered: true
        }], { session: systemSession });
      } 
      // Handle permission-based registration flow
      else {
        regPerm = await this._getPermissionData('', email as string);
        
        if (regPerm.hasRegistered) {
          throw AppError.Conflict('This permission has already been used');
        }

      if (
        isBusinessOwner
        && 'businessProfile' in rest && rest.businessProfile?.contactDetails?.companyPhone) {
        const businessPhone = rest.businessProfile.contactDetails.companyPhone;
      
        if (businessPhone !== regPerm.phone) {
          throw AppError.UnprocessableEntity(
            'Business phone number must be the same as the one used for the business registration.'
          );
        }
      }    

       const business = await Business.findOne({ 
          slug: regPerm.slug,
          isActive: true 
        }).session(systemSession);

        if (!business) {
          throw AppError.NotFound('Business not found or inactive');
        }
      }

      // Get user model and validate context
      const { models, businessObjId } = await this._getUserModels<typeof roleInterface>([role]);    
      const UserModel = this._resolveModel(models, modelKey);
      this._validateModelContext([UserModel], businessObjId);

      // Check for existing users with same email/phone
      await validators.checkDuplicateEntities(
        UserModel,
        { email, phone },
        {
          businessId: businessObjId,
          fieldAliases: { email: 'Email', phone: 'Phone' }
        }
      );
      await this.checkCrossDbDuplicates({ phone, email });

      // Create new user record
      const hashedPassword = await this._hashPassword(password);
      const verificationToken = this._generateVerificationToken();
      
      // Calculate the verification token expiration time once
      const verificationExpiresAt = new Date(
        Date.now() + VERIFICATION_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000
      );

      // Create the new user
      const [newUser] = await UserModel.create(
        [
          {
            ...rest,
            email,
            phone,
            password: hashedPassword,
            business: businessObjId, //For tenant isolation
            role: [role],
            isVerified: false,
            status: userStatus.soft.REG_PENDING,
            verificationToken,
            verificationTokenExpires: verificationExpiresAt,
          }
        ],
        { session }
      );

      if (!newUser) {
        throw AppError.InternalServerError('Registration failed due to server error. Please try later or contact support.');
      }
      // Update permission record for non-passkey registrations
      if (!passkey && regPerm) {
        regPerm.hasRegistered = true;
        await regPerm.save({ session: systemSession });
      }

      // Track client information and generate tokens
      await this._trackClientInfo(
        newUser._id as Types.ObjectId,
        email as string,
        businessObjId,
        '',
        { session }
      );

      // Send verification email and commit transactions
      await this._sendVerificationEmail(newUser, businessObjId, role);

      await Promise.all([
        session.commitTransaction(),
        systemSession.commitTransaction()
      ]);
      
      this._sendResponse({
        res: this.res,
        statusCode: 201,
        data: {
          user: newUser,
          message: 'Registration successful. Please verify your email.',
        }
      });

    } catch (error: any) {
      // Rollback transactions on error
      await Promise.all([
        session?.abortTransaction(),
        systemSession?.abortTransaction()
      ]);
      this._catchBlockErrors(error);
    } finally {
      // Clean up sessions
      await Promise.all([
        session?.endSession(),
        systemSession?.endSession()
      ]);
    }
  }

  /**
   * @method verifyAccount
   * @description Verifies a user account using the verification token
   * @template R - The UserRole type
   * @param {string} token - Verification token
   * @param {R} role - User role to verify
   * @returns {Promise<void>}
   */
  public async verifyAccount<R extends UserRole>(token: string, role: R): Promise<void> {
    let session: ClientSession | null = null;

    try {
      this._setRequestContext(this.req, checkNotCASLauth);
      session = await this.req.businessDb!.startSession();
      await session.startTransaction();

      const { modelKey } = this._getRoleConfig(role);
      const { models } = await this._getUserModels<UserInterface>([role]);
      const UserModel = this._resolveModel(models, modelKey);

      // Find user with valid verification token
      const user = await UserModel.findOne({
        verificationToken: token,
        verificationTokenExpires: { $gt: new Date() }
      }).session(session);

      if (!user) {
        throw AppError.BadRequest('Invalid or expired verification token');
      }

      if (!user.email) {
        throw AppError.BadRequest("User email is required");
      }

      // Track verification activity
      await this._trackClientInfo(
        user._id as Types.ObjectId,
        user.email,
        user.business as TypeBusinessId,
        '',
        { action: 'account_verification', session }
      );

      // Update user verification status
      await UserModel.updateOne(
        { _id: user._id, business: user.business },
        { 
          $set: { 
            isVerified: true,
            status: userStatus.soft.OFFLINE,
          },
          $unset: { 
            verificationToken: 1,
            verificationTokenExpires: 1 
          }
        }
      ).session(session);

        // Send success notification (fire-and-forget)
      await this._sendEmailOnSuccessRegistration(user, role)
      .catch(error => this._logEmailError(error, user._id as Types.ObjectId));

      await session.commitTransaction();

      this._sendResponse({
        res: this.res,
        statusCode: 200,
        data: { message: 'Account verified successfully. Now you can login.' }
      });
    } catch (error: any) {
      await session?.abortTransaction();
      this._catchBlockErrors(error);
    } finally {
      await session?.endSession();
    }
  }

/**
 * Registers a new admin user with elevated permissions
 * Note: 
 * 1. Admin user is registered directly and does not require email verification
 * 2. Admin user registration requires admin registration passkey
 * 
 * 
 * @async
 * @returns {Promise<void>}
 * @throws {AppError} When:
 *   - Request body is invalid (HTTP 400)
 *   - Admin passkey validation fails (HTTP 400)
 *   - Duplicate email/phone exists (HTTP 409)
 *   - Database operation fails (HTTP 422)
 *   - Unexpected system error occurs (HTTP 500)
 * 
 * @example
 * // Successful registration
 * await authController.registerAdmin();
 * 
 * @example
 * // Error handling
 * try {
 *   await authController.registerAdmin();
 * } catch (error) {
 *   if (error instanceof AppError) {
 *     // Handle specific error cases
 *   }
 * }
 */
public async registerAdmin(): Promise<void> {
  const adminRole = userRoles.ADMIN;
  let session: ClientSession | null = null;

  try {
    // Validate request structure
    handleNullRequestBody({ reqBody: this.req.body });

    // Start transaction
    session = await mongoose.startSession();
    await session.startTransaction();

    // Validate and sanitize input
    const validated = await this._validateWithJoi<IAdmin>(
      adminRegistrationSchema,
      this.req.body,
      { context: { userRole: adminRole } }
    );
    const { email, phone, password, passkey, ...rest } = validated;
    const masterKey: string = this.req.body.masterKey; 

    // Get required models
    const { Admin } = getSystemModels([ModelNames.ADMIN]);
    this._validateModelContext([Admin]);

    // Check for existing admin users
    const admin = await Admin.findOne({email: email});
    if (admin) {
      throw AppError.Conflict(`Admin user with email - ${email} - already registered`);
    }

    // Security validation
    const validAdminPasskey = this._validateAdminPassKey(passkey);

    //handle system admin limitation 
    await this._handleAdminRegLimitation(Admin);
    
    const hashedPassword = await this._hashPassword(password);

    // Create admin record
    const [newAdmin] = await Admin.create(
      [{
        ...rest,
        email,
        phone,
        password: hashedPassword,
        role: [adminRole],
        isVerified: true,
        status: userStatus.soft.OFFLINE,
        passkey: validAdminPasskey,
        lastActiveAt: new Date()
      }],
      { session }
    );

    if (!newAdmin) {
      throw AppError.UnprocessableEntity(
        'Admin registration failed. Please try again or contact support.'
      );
    }

    if (masterKey) {
      const MASTER_CODE = this._generateMasterCode(masterKey);
      if (!MASTER_CODE) {
        throw AppError.UnprocessableEntity(`Master code generation failed - ${ADMIN_MSG_GUIDE}`);
      }

      this.createMasterAdminOrReject(newAdmin, MASTER_CODE);
    }

    // Track client and audit info
    await this._trackClientInfo(
      newAdmin._id as Types.ObjectId,
      email as string,
      undefined,
      '',
      { session }
    );

    // Send success notification (fire-and-forget)
    await this._sendEmailOnSuccessRegistration(newAdmin, adminRole)
      .catch(error => this._logEmailError(error, newAdmin._id as Types.ObjectId));

    // Commit transaction and respond
    await session.commitTransaction();
    
    this._sendResponse({
      res: this.res,
      statusCode: 201,
      data: {
        user: this._sanitizeAdminResponse(newAdmin),
        message: 'Admin account created successfully',
        timestamp: new Date().toISOString()
      }
    });

  } catch (error: any) {
    this._catchBlockErrors(error, session);
 } finally {
    await session?.endSession().catch(() => null);
  }
}

/**
 * Logs email sending failures
 * @private
 * @param {Error} error - The email error
 * @param {Types.ObjectId} adminId - The admin's ID
 */
private _logEmailError(error: Error, adminId: Types.ObjectId): void {
  this._debug({
    name: 'Admin welcome email failed',
    error: 
    {
    ERROR: error.message,
    adminId,
    timestamp: new Date().toISOString()
  }
  });
}

/**
 * Sanitizes admin response data
 * @private
 * @param {IAdmin} admin - The admin document
 * @returns {Partial<IAdmin>} Sanitized admin data
 */
private _sanitizeAdminResponse(admin: IAdmin): Partial<IAdmin> {
  const { password, passkey, ...sanitized } = admin.toObject();
  return sanitized;
}

  /**
   * Gets the configuration for a specific role
   * @private
   * @template R - The UserRole type
   * @param {R} role - The user role
   * @returns {UserRoleConfig<UserInterface>}
   */
  private _getRoleConfig<R extends UserRole>(role: R): UserRoleConfig<UserInterface> {
    const config = this.roleConfigs[role];
    if (!config) {
      throw AppError.BadRequest(`Unsupported role: ${role}`);
    }
    return config as UserRoleConfig<UserInterface>;
  }

/**
 * Sends a success registration email to the user based on their role
 * 
 * @template R - The user role type extending from UserRole
 * @param {UserInterface} user - The registered user object
 * @param {R} role - The user's assigned role
 * @param {string} [businessName] - Optional business name for non-admin roles
 * @returns {Promise<void>} Resolves when email is sent or fails silently
 * 
 * @throws {AppError} When user email is missing (HTTP 400)
 * 
 * @example
 * // For admin user
 * await _sendEmailOnSuccessRegistration(adminUser, userRoles.ADMIN);
 * 
 * @example
 * // For business user
 * await _sendEmailOnSuccessRegistration(
 *   businessUser, 
 *   userRoles.BUSINESS_OWNER,
 *   'Acme Corp'
 * );
 */
private async _sendEmailOnSuccessRegistration<R extends UserRole>(
  user: UserInterface | IAdmin,
  role: R,
  businessName?: string,
): Promise<void> {
  if (!user.email) return;

  try {
    const name = this._getUserName(user, role);
    const isAdmin = role === userRoles.ADMIN;

    const templateData = {
      name,
      appName: config.connection.appName,
      year: new Date().getFullYear(),
      unsubscribeUrl: `${config.client.frontendUrl}/unsubscribe`,
      loginUrl: `${config.client.frontendUrl}/login`,
      ...(isAdmin ? {
        dashboardUrl: `${config.client.frontendUrl}/dashboard/admin`,
        docsUrl: `${config.client.frontendUrl}/doc`,
      } : {
        businessName,
        role: this._formatRoleName(role),
        onboardingUrl: `${config.client.frontendUrl}/onboarding`
      })
    };

    await this._sendMail({
      to: user.email,
      subject: isAdmin 
        ? `${config.connection.appName} Admin Account Activated` 
        : `Welcome to ${businessName || config.connection.appName}`,
      templateName: isAdmin ? 'admin-welcome' : 'user-welcome',
      templateData
    });
  } catch (error) {
    this._logEmailError(error as any, user._id as Types.ObjectId);
  }
}

/**
 * Formats role name for display in email
 * @private
 * @param {string} role - The raw role string
 * @returns {string} Formatted role name
 * 
 * @example
 * _formatRoleName('business_owner') // returns 'bonafied Business Owner'
 */
private _formatRoleName(role: string): string {
  const cleanedRole = role.includes('_') 
    ? formatString(role.split('_').join(' '), 1) 
    : role;
  return `bonafied ${cleanedRole}`;
}
   
/**
 * Enforces system-wide admin registration limits
 * 
 * @private
 * @async
 * @param {Model<IAdmin>} AdminModel - Mongoose model for Admin documents
 * @returns {Promise<void>} Resolves if under limit, throws if limit reached
 * @throws {AppError} 422 - When maximum allowed system admins is exceeded
 * 
 * @example
 * // Basic usage in registration flow
 * await handleAdminRegLimitation(AdminModel);
 * 
 * @example
 * // With error handling
 * try {
 *   await handleAdminRegLimitation(AdminModel);
 * } catch (error) {
 *   if (error instanceof AppError && error.statusCode === 422) {
 *     // Handle admin limit reached
 *   }
 * }
 */
private async _handleAdminRegLimitation(AdminModel: Model<IAdmin>): Promise<void> {
  const MAX_ALLOWED_SYSTEM_ADMINS = config.settings.maxAllowedSystemAdmins ?? 1;
  const adminRole = userRoles.ADMIN;

  // Validate configuration
  if (typeof MAX_ALLOWED_SYSTEM_ADMINS !== 'number' || MAX_ALLOWED_SYSTEM_ADMINS <= 0) {
    throw AppError.InternalServerError('Invalid admin limit configuration');
  }

  try {
    // Count only active admin accounts
    const adminCount = await AdminModel.countDocuments({
      role: adminRole,
      status: { $ne: 'deleted' } // Exclude soft-deleted admins
    });

    if (adminCount >= MAX_ALLOWED_SYSTEM_ADMINS) {
      throw AppError.UnprocessableEntity(
        `Maximum number of system admins reached (${MAX_ALLOWED_SYSTEM_ADMINS}). ` +
        'Please contact your system administrator for assistance.'
      );
    }
  } catch (error) {
    // Handle database errors separately
    if (error instanceof AppError) throw error;
    
    throw AppError.ServiceUnavailable(
      'Unable to verify admin registration limits. ' +
      'Please try again later or contact support.'
    );
  }
}

    /**
     * Check and Validates a provided passkey against the business's stored passkeys
     * Note: passkey is neither formated nor normalized to ensure strict provission of the value
     * User most provide the exact value
     * @private
     * @param {string} passkey - The passkey to validate
     * @param {IBusiness} business - The business entity containing the valid passkeys
     * @returns {Boolean} returns true if passkey passes
     * @throws {AppError} If the passkey is invalid or doesn't match any role
     */
    // private _hasValidPassKey(passkey: string, business: IBusiness): boolean {
    //   if (passkey.length > MAX_PASS_KEY || typeof passkey !== 'string') {
    //     throw AppError.BadRequest('Invalid passkey provided');
    //   } 
  //
    //   // Ensure the passkey matches either of the two
    //   if (passkey !== business.customerPassKey && passkey !== business.staffPassKey) { 
    //     throw AppError.BadRequest('Invalid: Provide a correct passkey or request for manual permission');
    //   }
  //
  //   return true
  //  }

}

export default RegistrationServices;