import { Request, Response, NextFunction } from "express";
import { 
  AuthUser, 
  BusinessProfile, 
  CustomerProfile, 
  IAdmin, 
  IBusinessOwner, 
  ICustomer, 
  IStaff, 
  UserRole,
  StaffProfile 
} from "@/types/users/IUsers.type";
import { AppError } from "@/utils/tools/appError";
import { userRoles } from "@/lib/userRoles";
import AuthBaseServices, { ADMIN_MSG_GUIDE } from "@/services/authentication/authBase.service";
import { handleNullRequestBody } from "@/utils/helpers/validations.helper";
import mongoose, { ClientSession, Types, UpdateWriteOpResult, DeleteResult } from "mongoose";
import { toObjectId } from "@/utils/tools/idConverter";
import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import { ModelNames } from "@/models/dbModels";
import { ObjectSchema } from "joi";
import { flags, userStatus } from "@/lib/common.lib";
import { businessOwnerUpdateSchema } from "@/models/validators/auth/update/businessOwner.update.schema";
import { customerUpdateSchema } from "@/models/validators/auth/update/customer.update.schema";
import { staffUpdateSchema } from "@/models/validators/auth/update/staff.update.schema";
import { adminUpdateSchema } from "@/models/validators/auth/update/admin.update.schema";
import { validators } from "@/utils/helpers/validators/validators.helper";
import userTools from "@/utils/helpers/others/userTools.helper";
import { actions } from "@/services/CASL/authCaslData";

// Constants
const checkNotCASLauth = flags.checkNotCASLauth;

const VERIFICATION_TOKEN_EXPIRY_HOURS = 24;

const ADMIN = userRoles.ADMIN;
const BUSINESS_OWNER = userRoles.BUSINESS_OWNER;
const CUSTOMER = userRoles.CUSTOMER;
const STAFF = userRoles.STAFF;
const MANAGER = userRoles.MANAGER;
const USER = userRoles.USER;

const ALLOWED_ROLES_FOR_UPDATES = [ADMIN, BUSINESS_OWNER, MANAGER, STAFF, CUSTOMER];


type UserInterface = IBusinessOwner | ICustomer | IStaff;

interface UserRoleConfig<T extends UserInterface> {
  schema: ObjectSchema<T>;
  modelKey: string;
  interface: T;
}

/**
 * @class AuthModificationsServices
 * @extends AuthBaseServices
 * @description Service class handling user modification operations with separate flows for admin and regular users
 */
class AuthModificationsServices extends AuthBaseServices {
  protected readonly verificationTokenExpiryHours = VERIFICATION_TOKEN_EXPIRY_HOURS;
  private readonly roleConfigs = {
    [BUSINESS_OWNER]: {
      schema: businessOwnerUpdateSchema as ObjectSchema<IBusinessOwner>,
      modelKey: BUSINESS_OWNER,
      interface: {} as IBusinessOwner
    },
    [CUSTOMER]: {
      schema: customerUpdateSchema as ObjectSchema<ICustomer>,
      modelKey: CUSTOMER,
      interface: {} as ICustomer
    },
    [STAFF]: {
      schema: staffUpdateSchema as ObjectSchema<IStaff>,
      modelKey: STAFF,
      interface: {} as IStaff
    },
    [ADMIN]: {
      schema: adminUpdateSchema as ObjectSchema<IAdmin>,
      modelKey: ADMIN,
      interface: {} as IAdmin
    },
    [MANAGER]: {
      schema: staffUpdateSchema as ObjectSchema<IStaff>, //default manager schema to staff
      modelKey: MANAGER,
      interface: {} as IStaff
    },
    [USER]: {
      schema: customerUpdateSchema as ObjectSchema<ICustomer>, // default any user to customer
      modelKey: USER,
      interface: {} as ICustomer
    }
  } as const;

  constructor(req: Request, res: Response, next: NextFunction) {
    super(ModelNames.BUSINESS_OWNER, req, res, next);
  }

  /**
   * @method updateUser
   * @description Updates an existing user with proper validation and permission checks
   * @template R - The UserRole type
   * @param {R} role - The role of the user to update
   * @param {Types.ObjectId} userId - The ID of the user to update
   * @returns {Promise<void>}
    */
  public async updateUser<R extends UserRole>(role: R, userId: Types.ObjectId): Promise<void> {
  let session: ClientSession | null = null;
  let systemSession: ClientSession | null = null;

  try {
    // Guide runtime error if admin is mistakenly passed to multi-tenant aware db
    this.checkRoleDbCompatibility(role as UserRole, this.req);

    this._setRequestContext(this.req, true);
    const Resource = this.determineSubjectByRole(role);

    // Set authorization
    await this._authorizeRequest({
      requiredRoles: ALLOWED_ROLES_FOR_UPDATES, 
      action: actions.UPDATE,
      subject: Resource,
    });

    // Initialize context and validate request
    this._setRequestContext(this.req, true);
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
      { context: { userRole: role } }
    );
    const { email: newEmail, phone: newPhoneNumber, password, ...rest } = validated;
    const newPhone = validators.validatePhoneNumber(newPhoneNumber as string);

    // Get current user data and verify permissions
    const { models, businessObjId } = await this._getUserModels<typeof roleInterface>([role]);
    const UserModel = this._resolveModel(models, modelKey);
    this._validateModelContext([UserModel], businessObjId);

    const currentUser = await UserModel.findOne({
      _id: userId,
      business: businessObjId
    }).session(session);

    if (!currentUser) {
      throw AppError.NotFound('User not found');
    }

    // Check if requester is the user or has admin privileges
    const isSelfUpdate = this.req.user?._id.equals(userId);
    const isAdmin = this.req.user?.role.includes(ADMIN);

    // Handle email change (requires re-verification)
    if (newEmail && newEmail !== currentUser.email) {
      await this.checkCrossDbDuplicates({ email: newEmail });
      await validators.checkDuplicateEntities(
        UserModel,
        { email: newEmail, _id: { $ne: currentUser._id } },
        { businessId: businessObjId, fieldAliases: { email: 'Email' } }
      );

      currentUser.email = newEmail;
      currentUser.isVerified = false;
      currentUser.verificationToken = this._generateVerificationToken();
      currentUser.verificationTokenExpires = new Date(
        Date.now() + this.verificationTokenExpiryHours * 60 * 60 * 1000
      );
    }

    // Handle phone number change
    if (newPhone && newPhone !== currentUser.phone) {
      await validators.checkDuplicateEntities(
        UserModel,
        { phone: newPhone, _id: { $ne: currentUser._id } },
        { businessId: businessObjId, fieldAliases: { phone: 'Phone' } }
      );
      currentUser.phone = newPhone;
    }

    // Handle password change
    if (password) {
      if (!isSelfUpdate) throw AppError.Forbidden('Only the user can change their password');
      currentUser.password = await this._hashPassword(password);
    }

    // Handle role changes (admin only)
    if ('role' in rest && rest.role) {
      if (!isAdmin) throw AppError.Forbidden('Only admins can change user roles');
      currentUser.role = rest.role;
    }

    // Handle business owner specific validations
    if (userTools.isBusinessOwner(role) && 'businessProfile' in rest) {
      const { companyPhone } = rest.businessProfile?.contactDetails || {};
      
      if (companyPhone) {
        const { RegPermit } = getSystemModels([ModelNames.REG_PERMIT]);
        const regPerm = await RegPermit.findOne({
          email: currentUser.email,
          role: userRoles.BUSINESS_OWNER
        }).session(systemSession);

        if (regPerm && companyPhone !== regPerm.phone) {
          throw AppError.UnprocessableEntity(
            'Business phone number must match the original registration'
          );
        }
      }
    }

    // NEW: Improved nested field update handling
    const updateData = Object.fromEntries(
      Object.entries(rest).filter(([key]) => key !== 'role')
    );

      // Iterate through each key-value pair in the update data
    for (const [key, value] of Object.entries(updateData)) {
      // Check if the value is a non-array object (nested structure)
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        
        // Handle Business Profile updates for Business Owner role
        if (key === 'businessProfile' && userTools.isBusinessOwner(role)) {
          // Type assertion to ensure proper TypeScript typing
          const user = currentUser as mongoose.Document & IBusinessOwner;
          // Cast profile as Mongoose Subdocument to access toObject()
          const businessProfile = user.businessProfile as mongoose.Types.Subdocument & BusinessProfile;
          
          // Merge existing profile with new values while preserving Mongoose functionality
          user.set('businessProfile', {
            ...businessProfile.toObject(), // Convert to plain object to safely spread
            ...value                      // Apply updates from request
          });
          // Explicitly mark as modified for Mongoose change tracking
          user.markModified('businessProfile');
        } 
        
        // Handle Customer Profile updates for Customer role
        else if (key === 'customerProfile' && role === userRoles.CUSTOMER) {
          const user = currentUser as mongoose.Document & ICustomer;
          const customerProfile = user.customerProfile as mongoose.Types.Subdocument & CustomerProfile;
          
          user.set('customerProfile', {
            ...customerProfile.toObject(), // Preserve existing data
            ...value                      // Apply updates
          });
          user.markModified('customerProfile');
        } 
        
        // Handle Staff Profile updates for Staff role
        else if (key === 'staffProfile' && role === userRoles.STAFF) {
          const user = currentUser as mongoose.Document & IStaff;
          const staffProfile = user.staffProfile as mongoose.Types.Subdocument & StaffProfile;
          
          user.set('staffProfile', {
            ...staffProfile.toObject(), // Convert to plain object
            ...value                   // Merge with new values
          });
          user.markModified('staffProfile');
        } 
        
        // Default handling for other nested objects
        else {
          // Directly set the value for non-profile nested objects
          currentUser.set(key, value);
          // Ensure Mongoose tracks the modification
          currentUser.markModified(key);
        }
      } 
      // Handle primitive values (non-objects) and arrays
      else {
        // Only update if the field exists in the schema
        if (key in currentUser) {
          // Use Mongoose's set for proper change tracking
          currentUser.set(key, value);
        }
      }
    }

    // Save the updated user
    await currentUser.save({ session });

    // If email was changed, send verification email
    if (newEmail && newEmail !== currentUser.email) {
      await this._sendVerificationEmail(currentUser, businessObjId, role);
    }

    // Commit transactions
    await Promise.all([
      session.commitTransaction(),
      systemSession.commitTransaction()
    ]);

    this._sendResponse({
      res: this.res,
      statusCode: 200,
      data: {
        user: currentUser,
        message: newEmail ? 
          'Profile updated successfully. Please verify your new email.' : 
          'Profile updated successfully.'
      }
    });

  } catch (error: any) {
    await Promise.all([
      session?.abortTransaction(),
      systemSession?.abortTransaction()
    ]);
    this._catchBlockErrors(error);
  } finally {
    await Promise.all([
      session?.endSession(),
      systemSession?.endSession()
    ]);
  }
}

  /**
   * Updates an existing admin user with proper validation and security checks
   * @param {Types.ObjectId} adminId - The ID of the admin to update
   * @returns {Promise<void>}
   */
  public async updateAdminUser(adminId: Types.ObjectId): Promise<void> {
    let session: ClientSession | null = null;

    try {
       
       //set authorization
      await this._authorizeAdminRequest({
        requiredRoles: [ADMIN], 
        checkStatus: true
      });

      handleNullRequestBody({ reqBody: this.req.body });
      session = await mongoose.startSession();
      await session.startTransaction();

      const validated = await this._validateWithJoi<IAdmin>(
        adminUpdateSchema,
        this.req.body,
        { context: { userRole: ADMIN } }
      );
      const { email: newEmail, phone: newPhoneNumber, password, passkey, ...rest } = validated;
      const newPhone = validators.validatePhoneNumber(newPhoneNumber as string);
      
      const masterKey: string = this.req.body.masterKey;

      const { Admin } = getSystemModels([ModelNames.ADMIN]);
      this._validateModelContext([Admin]);

      const currentAdmin = await Admin.findById(adminId).session(session);
      if (!currentAdmin) throw AppError.NotFound('Admin user not found');

      const isSelfUpdate = this.req.user?._id.equals(adminId);
      if (!isSelfUpdate && !userTools.isMasterAdmin(this.req.user as AuthUser)) {
        throw AppError.Forbidden('You do not have permission to update this admin');
      }

      // Handle email change
      if (newEmail && newEmail !== currentAdmin.email) {
        const existingAdmin = await Admin.findOne({ email: newEmail }).session(session);
        if (existingAdmin &&  !(existingAdmin._id as Types.ObjectId).equals(toObjectId(adminId))) {
          throw AppError.Conflict(`Admin user with email - ${newEmail} - already exists`);
        }
        currentAdmin.email = newEmail;
      }

      // Handle phone change
      if (newPhone && newPhone !== currentAdmin.phone) {
        const existingAdmin = await Admin.findOne({ phone: newPhone }).session(session);
        if (existingAdmin &&  !(existingAdmin._id as Types.ObjectId).equals(toObjectId(adminId))) {
          throw AppError.Conflict(`Admin user with phone - ${newPhone} - already exists`);
        }
        currentAdmin.phone = newPhone;
      }

      // Handle password change
      if (password) {
        if (!isSelfUpdate && !userTools.isMasterAdmin(this.req.user as AuthUser)) {
          throw AppError.Forbidden(
            'Password changes for other accounts are restricted to the master admin'
          );
        }
        currentAdmin.password = await this._hashPassword(password);
      }

      // Handle passkey change
      if (passkey) {
        if (!userTools.isMasterAdmin(this.req.user as AuthUser)) {
          throw AppError.Forbidden('Only master admin can change passkeys');
        }
        currentAdmin.passkey = this._validateAdminPassKey(passkey);
      }

      if (masterKey) {
        const MASTER_CODE = this._generateMasterCode(masterKey);
        if (!MASTER_CODE) {
          throw AppError.UnprocessableEntity(`Master code generation failed - ${ADMIN_MSG_GUIDE}`);
        }
        this.createMasterAdminOrReject(currentAdmin, MASTER_CODE);
      }

      // Update other fields
      const protectedFields = ['_id', 'createdAt', 'updatedAt', 'lastActiveAt'];
      Object.keys(rest).forEach(key => {
        if (!protectedFields.includes(key) && key in currentAdmin) {
          (currentAdmin as any)[key] = (rest as any)[key];
        }
      });

      currentAdmin.updatedAt = new Date();
      await currentAdmin.save({ session });
      await session.commitTransaction();
      
      this._sendResponse({
        res: this.res,
        statusCode: 200,
        data: {
          user: this._sanitizeAdminResponse(currentAdmin),
          message: 'Admin account updated successfully',
          timestamp: new Date().toISOString()
        }
      });

    } catch (error: any) {
      await session?.abortTransaction();
      this._catchBlockErrors(error, session);
    } finally {
      await session?.endSession();
    }
  }

  /**
   * Deletes a user (permanent/hard delete by default)
   * @param {Types.ObjectId} userId - The ID of the user to delete
   * @param {UserRole} role - The role of the user being deleted
   * @param {boolean} [hardDelete=true] - Whether to perform a hard delete
   * @returns {Promise<void>}
   */
  public async deleteUser(userId: Types.ObjectId, role: UserRole, hardDelete: boolean = true): Promise<void> {
    let session: ClientSession | null = null;
    let systemSession: ClientSession | null = null;

    try {
      // Validate role compatibility with database
      this.checkRoleDbCompatibility(role as UserRole, this.req);
      this._setRequestContext(this.req, true);
      const Resource = this.determineSubjectByRole(role);

      // Authorize the request
      await this._authorizeRequest({
        requiredRoles: ALLOWED_ROLES_FOR_UPDATES, 
        action: actions.UPDATE,
        subject: Resource,
      });

      // Start transactions
      session = await this.req.businessDb!.startSession();
      systemSession = await mongoose.startSession();
      await Promise.all([session.startTransaction(), systemSession.startTransaction()]);

      // Get user model and verify existence
      const { modelKey } = this._getRoleConfig(role);
      const { models, businessObjId } = await this._getUserModels([role]);
      const UserModel = this._resolveModel(models, modelKey);

      const user = await UserModel.findOne({
        _id: toObjectId(userId),
        business: businessObjId
      }).session(session);

      if (!user) throw AppError.NotFound('User not found');

      let result: UpdateWriteOpResult | DeleteResult;
      if (hardDelete) {
        // Perform hard delete
        result = await UserModel.deleteOne({ _id: user._id, business: businessObjId }).session(session);
        
        // Clean up related system records
        if (user.email) {
          const { RegPermit } = getSystemModels([ModelNames.REG_PERMIT]);
          await RegPermit.deleteOne({ email: user.email }).session(systemSession);
        }
      } else {
        // Perform soft delete
        result = await UserModel.updateOne(
          { _id: user._id, business: businessObjId },
          { $set: { status: userStatus.critical.DELETION, deletedAt: new Date() } }
        ).session(session);
      }

      // Verify operation success
      if ((hardDelete && !(result as DeleteResult).deletedCount) || 
          (!hardDelete && !(result as UpdateWriteOpResult).modifiedCount)) {
        throw AppError.UnprocessableEntity('User deletion failed');
      }

      // Log deletion for audit trail
      await this._trackClientInfo(
        user._id as Types.ObjectId,
        user.email || 'unknown',
        businessObjId,
        '',
        { action: hardDelete ? 'user_hard_delete' : 'user_soft_delete', session }
      );

      // Commit transactions
      await Promise.all([session.commitTransaction(), systemSession.commitTransaction()]);

      // Send success response - THIS WAS MISSING IN ORIGINAL CODE
      this._sendResponse({
        res: this.res,
        statusCode: 200,
        data: {
          message: hardDelete 
            ? 'User permanently deleted successfully' 
            : 'User marked for deletion successfully'
        }
      });

    } catch (error: any) {
      await Promise.all([session?.abortTransaction(), systemSession?.abortTransaction()]);
      this._catchBlockErrors(error, session);
    } finally {
      await Promise.all([session?.endSession(), systemSession?.endSession()]);
    }
  }
  
  /**
   * Deletes an admin user (special handling)
   * @param {Types.ObjectId} adminId - The ID of the admin to delete
   * @param {boolean} [hardDelete=true] - Whether to perform a hard delete
   * @returns {Promise<void>}
   */
  public async deleteAdminUser(adminId: Types.ObjectId, hardDelete: boolean = true): Promise<void> {
    let session: ClientSession | null = null;

    try {
      // Authorize the admin request - checks if current user has admin privileges
      await this._authorizeAdminRequest({
        requiredRoles: [ADMIN], 
        checkStatus: true
      });

      // Start database transaction
      session = await mongoose.startSession();
      await session.startTransaction();

      // Get Admin model and validate context
      const { Admin } = getSystemModels([ModelNames.ADMIN]);
      this._validateModelContext([Admin]);

      // Get master key from request body (required for master admin deletion)
      const masterKey: string = this.req.body.masterKey;
      
      // Find the admin to be deleted within the transaction
      const admin = await Admin.findById(toObjectId(adminId)).session(session);
      if (!admin) throw AppError.NotFound('Admin not found');

      // Prevent deletion of master admin by non-master admins
      if (!userTools.isMasterAdmin(this.req.user as AuthUser) && 
          userTools.isMasterAdmin(admin as AuthUser)) {
        throw AppError.Forbidden('Cannot delete master admin without proper privileges');
      }

      // Additional protection for master admin deletion
      if (userTools.isMasterAdmin(admin as AuthUser)) {
        // Master admin must provide masterKey to delete another master admin
        if (userTools.isMasterAdmin(this.req.user as AuthUser) && !masterKey) {
          throw AppError.Forbidden('Master key required for master admin deletion');
        }

        // Verify master code matches
        const masterCode = this._generateMasterCode(masterKey);
        if (!masterCode || admin.masterCode !== masterCode) {
          throw AppError.UnprocessableEntity('Invalid master code for admin deletion');
        }
      }

      // Prevent deletion of the last remaining master admin
      if (await this._isLastMasterAdmin(admin._id as Types.ObjectId)) {
        throw AppError.Forbidden('Cannot delete the last remaining admin');
      }

      // Perform deletion (hard or soft) based on parameter
      let result: UpdateWriteOpResult | DeleteResult;
      if (hardDelete) {
        result = await Admin.deleteOne({ _id: admin._id }).session(session);
      } else {
        result = await Admin.updateOne(
          { _id: admin._id },
          { $set: { status: userStatus.critical.DELETION, deletedAt: new Date() } }
        ).session(session);
      }

      // Verify the operation was successful
      if ((hardDelete && !(result as DeleteResult).deletedCount) || 
          (!hardDelete && !(result as UpdateWriteOpResult).modifiedCount)) {
        throw AppError.UnprocessableEntity('Admin deletion failed');
      }

      // Log the deletion action for audit purposes
      await this._trackClientInfo(
        admin._id as Types.ObjectId,
        admin.email || 'unknown',
        undefined,
        '',
        { action: hardDelete ? 'admin_hard_delete' : 'admin_soft_delete', session }
      );

      // Commit the transaction if everything succeeded
      await session.commitTransaction();

      // ADDED: Send success response to client
      this._sendResponse({
        res: this.res,
        statusCode: 200,
        data: {
          success: true,
          message: hardDelete 
            ? 'Admin account permanently deleted' 
            : 'Admin account marked for deletion'
        }
      });

    } catch (error: any) {
      // Rollback transaction on error
      await session?.abortTransaction();
      // Handle errors consistently
      this._catchBlockErrors(error, session);
    } finally {
      // Clean up session
      await session?.endSession();
    }
  }

  // ==================== PRIVATE METHODS ====================
  private async _isLastMasterAdmin(excludeId: Types.ObjectId): Promise<boolean> {
    const { Admin } = getSystemModels([ModelNames.ADMIN]);
    const activeAdminCount = await Admin.countDocuments({
      _id: { $ne: excludeId },
      isMaster: true,
      status: { $ne: userStatus.critical.DELETION }
    });
    return activeAdminCount === 0;
  }

  private _sanitizeAdminResponse(admin: IAdmin): Partial<IAdmin> {
    const { password, passkey, ...sanitized } = admin.toObject();
    return sanitized;
  }

  private _getRoleConfig<R extends UserRole>(role: R): UserRoleConfig<UserInterface> {
    const config = this.roleConfigs[role];
    if (!config) throw AppError.BadRequest(`Unsupported role: ${role}`);
    return config as UserRoleConfig<UserInterface>;
  }

}

export default AuthModificationsServices;


//OLD UPDATE USER VERSION
/* 

    public async updateUser<R extends UserRole>(role: R, userId: Types.ObjectId): Promise<void> {
      let session: ClientSession | null = null;
      let systemSession: ClientSession | null = null;

      try {
        //guide runtime error if admin is mistakenly passed to 
        //to multi-tenant aware db
         this.checkRoleDbCompatibility(role as UserRole, this.req);

        this._setRequestContext(this.req, true);
        const Resource = this.determineSubjectByRole(role);

        //set authorization
        await this._authorizeRequest({
          requiredRoles: ALLOWED_ROLES_FOR_UPDATES, 
          action: actions.UPDATE,
          subject: Resource,
        });

        // Initialize context and validate request
        this._setRequestContext(this.req, true);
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
          { context: { userRole: role } }
        );
        const { email: newEmail, phone: newPhone, password, ...rest } = validated;

        // Get current user data and verify permissions
        const { models, businessObjId } = await this._getUserModels<typeof roleInterface>([role]);
        const UserModel = this._resolveModel(models, modelKey);
        this._validateModelContext([UserModel], businessObjId);

        const currentUser = await UserModel.findOne({
          _id: userId,
          business: businessObjId
        }).session(session);

        if (!currentUser) {
          throw AppError.NotFound('User not found');
        }

        // Check if requester is the user or has admin privileges
        const isSelfUpdate = this.req.user?._id.equals(userId);
        const isAdmin = this.req.user?.role.includes(ADMIN);

        // Handle email change (requires re-verification)
        if (newEmail && newEmail !== currentUser.email) {
          await validators.checkDuplicateEntities(
            UserModel,
            { email: newEmail, _id: { $ne: currentUser._id } },
            { businessId: businessObjId, fieldAliases: { email: 'Email' } }
          );

          currentUser.email = newEmail;
          currentUser.isVerified = false;
          currentUser.verificationToken = this._generateVerificationToken();
          currentUser.verificationTokenExpires = new Date(
            Date.now() + this.verificationTokenExpiryHours * 60 * 60 * 1000
          );
        }

        // Handle phone number change
        if (newPhone && newPhone !== currentUser.phone) {
          await validators.checkDuplicateEntities(
            UserModel,
            { phone: newPhone, _id: { $ne: currentUser._id } },
            { businessId: businessObjId, fieldAliases: { phone: 'Phone' } }
          );
          currentUser.phone = newPhone;
        }

        // Handle password change
        if (password) {
          if (!isSelfUpdate) throw AppError.Forbidden('Only the user can change their password');
          currentUser.password = await this._hashPassword(password);
        }

        // Handle role changes (admin only)
        if ('role' in rest && rest.role) {
          if (!isAdmin) throw AppError.Forbidden('Only admins can change user roles');
          currentUser.role = rest.role;
        }

        // Handle business owner specific validations
        if (userTools.isBusinessOwner(role) && 'businessProfile' in rest) {
          const { companyPhone } = rest.businessProfile?.contactDetails || {};
          
          if (companyPhone) {
            const { RegPermit } = getSystemModels([ModelNames.REG_PERMIT]);
            const regPerm = await RegPermit.findOne({
              email: currentUser.email,
              role: userRoles.BUSINESS_OWNER
            }).session(systemSession);

            if (regPerm && companyPhone !== regPerm.phone) {
              throw AppError.UnprocessableEntity(
                'Business phone number must match the original registration'
              );
            }
          }
        }

        // Update other fields
        const updateData = Object.fromEntries(
          Object.entries(rest).filter(([key]) => key !== 'role' && key !== 'businessProfile')
        );
        Object.assign(currentUser, updateData);

        // Save the updated user
        await currentUser.save({ session });

        // If email was changed, send verification email
        if (newEmail && newEmail !== currentUser.email) {
          await this._sendVerificationEmail(currentUser, businessObjId, role);
        }

        // Commit transactions
        await Promise.all([
          session.commitTransaction(),
          systemSession.commitTransaction()
        ]);

        this._sendResponse({
          res: this.res,
          statusCode: 200,
          data: {
            user: currentUser,
            message: newEmail ? 
              'Profile updated successfully. Please verify your new email.' : 
              'Profile updated successfully.'
          }
        });

      } catch (error: any) {
        await Promise.all([
          session?.abortTransaction(),
          systemSession?.abortTransaction()
        ]);
        this._catchBlockErrors(error);
      } finally {
        await Promise.all([
          session?.endSession(),
          systemSession?.endSession()
        ]);
      }
    }

*/