import mongoose, { Model, ClientSession } from 'mongoose';
import BaseController from "../base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import { AppError } from "@/utils/tools/appError";
import { NextFunction, Request, Response } from "express";
import AsyncHandler from "express-async-handler";
import RegPermit, { IRegPermit } from '@/models/SYSTEM-DB/RegPermit.model';
import { 
  formatString, 
  handleNullRequestBody, 
  sanitizeString, 
} from '@/utils/helpers/validations.helper';
import { UserRole } from '@/types/users/IUsers.type';
import { runEmailValidation, validateAndFormatSlug, validateMobileNumber } from '@/utils/helpers/joi.helper';
import { userRoles } from '@/lib/userRoles';
import config from '@/config/appConfig';
import { TypeAppSettingsNames } from '@/lib/common.lib';
import { validators } from '@/utils/helpers/validators/validators.helper';

// Interfaces
interface CreateRegPermRequest {
  email: string;  
  phone: string;
  role: UserRole;
  slug: string;
  emailPermKey: string;
  settingsName: TypeAppSettingsNames;
}

interface UpdateRegPermRequest {
  email?: string;
  phone?: string;
  role?: UserRole;
  slug?: string;
  hasRegistered?: boolean;
  emailPermKey?: string;
  settingsName: TypeAppSettingsNames;
}

interface IRegPermitQueryParams {
  page?: number;
  limit?: number;
  sort?: string;
  role?: UserRole;
  hasRegistered?: boolean;
  [key: string]: any; // Add index signature to fix TypeScript error
}

type GrandPermRoles = {
  isBusinessOwner: boolean;
  isAdminForBusiness: boolean;
  ADMIN: UserRole;
  BUSINESS_OWNER: UserRole;
};

class PermissionController extends BaseController {
  private regPermitModel: Model<IRegPermit>;

  constructor() {
    super(ModelNames.REG_PERMIT);
    this.regPermitModel = RegPermit;
  }
  
  private _getGrandPerms(role: UserRole): GrandPermRoles {
    const isBusinessOwner = role === userRoles.BUSINESS_OWNER;
    const isAdminForBusiness = role === userRoles.ADMIN;
    const ADMIN = userRoles.ADMIN;
    const BUSINESS_OWNER = userRoles.BUSINESS_OWNER;
  
    return { isBusinessOwner, isAdminForBusiness, ADMIN, BUSINESS_OWNER };
  }
  
  /**
   * Creates a new registration permission record after validating all inputs and checking business ownership
   * 
   * @desc    Creates a registration permission for a user with specified role. For business owners, 
   *          creates a new business association. For other roles, verifies existing business ownership.
   *          Requires admin permission key for authorization.
   * 
   * @route   POST /api/v1/business/create-perm
   * @access  Private (System Admin)
   * 
   * @param   {Object} body - Request body containing permission details
   * @param   {string} body.email - Valid email address to grant permission to (must be unique)
   * @param   {string} body.phone - Valid phone number associated with the business
   * @param   {UserRole} body.role - Role to assign (must be valid user role)
   * @param   {string} [body.slug] - Business slug (required for BUSINESS_OWNER role)
   * @param   {string} body.emailPermKey - Admin permission key for authorization to grant business_owner and admin (the actual business) permission 
   * 
   * @returns {Object} Success response containing:
   * @returns {Object} data - The created RegPermit document
   * @returns {string} message - Success message
   * 
   * @throws  {AppError.BadRequest} 400 - If required fields are missing or invalid
   * @throws  {AppError.Conflict} 409 - If email already has permission
   * @throws  {AppError.Unauthorized} 401 - If permission key is invalid
   * @throws  {AppError.NotFound} 404 - If business not found for non-owner roles
   * @throws  {AppError.InternalServerError} 500 - For database/transaction errors
   */
  public createRegPerm = AsyncHandler(async (
    req: Request<{}, {}, CreateRegPermRequest>, 
    res: Response, 
    next: NextFunction
  ): Promise<void> => {
    this._setContext(req, res, next);

    const session = await this._startSession();
    try {
      await session.startTransaction();
      
      // Validate request body exists
      handleNullRequestBody({
        reqBody: req.body, 
        customMsg: 'Registration permission data is required',
      });

      const { email, phone: inputPhone, role, slug, emailPermKey } = req.body;
      const phone = validators.validatePhoneNumber(inputPhone as string);

      const { 
         isAdminForBusiness, 
         isBusinessOwner, 
         BUSINESS_OWNER,
       } = this._getGrandPerms(role);

      // Validate all inputs
      this._validateRole(role);
      const validatedEmail = this._validateEmail(email);
      this._validatePhone(phone);
      const validatedSlug = validateAndFormatSlug(slug);
     const appSettingsName = config.settings.appSettingsName;

      // Check for existing permission
      const existingPermit = await this.regPermitModel.findOne({ email: validatedEmail });
      if (existingPermit) {
        throw AppError.Conflict('This email already has registration permission');
      }

      // Verify admin access rights
      this._canAccessPermRoutes(role, emailPermKey);

      let slugToStore: string;
      
      if (isAdminForBusiness) {
        // If the role is admin, the permission is intended for business
        // Therefore, business must provide a slug
        if (!validatedSlug) {
          throw AppError.BadRequest('Business slug is required to grant business registration permission');
        }
        
        // Check if slug is already taken
        const existingSlug = await this.regPermitModel.find({ slug: validatedSlug });
        if (existingSlug.length > 0) {
          throw AppError.Conflict(`Business with the provided slug: ${validatedSlug} already registered`);
        }

        // Check if a business with this phone number and an admin already exists.
        // Prevent creating another admin permission for the same business.
        const existingBusiness = await this._getBusinessIfExists(phone);
        if (existingBusiness) {
          throw AppError.Conflict('Access denied: Business with this admin already exists');
        }

        slugToStore = validatedSlug;
      } else {
        // For user (non-business) registration, verify business exists and use the already stored slug

        // Ensure business owner uniqueness 
        // Prevent creating another business owner permission for the same business.
      if (isBusinessOwner) {
        const existingBusinessOwnerPerm =  
        await this.regPermitModel.findOne({phone: phone, role: BUSINESS_OWNER});
      if (existingBusinessOwnerPerm) {
        throw AppError.Conflict('Access denied: Business already has existing ownership'); 
      }}

        const foundBusiness = await this._getBusinessIfExists(phone);
          if (!foundBusiness) {
            throw AppError.NotFound('No business recognized with the provided phone number. Note: Business must be registered with admin role before other permissions');
          }
        slugToStore = foundBusiness.slug;
      }

      // Create new permission record
      const [newRegPerm] = await this.regPermitModel.create([{
        email: validatedEmail,
        phone,
        role,
        slug: slugToStore,
        settingsName: appSettingsName,
        hasRegistered: false,
      }], { session });

      await session.commitTransaction();
      
      this._sendResponse({
        res,
        statusCode: 201,
        message: 'Registration permission created successfully',
        data: newRegPerm
      });
    } catch (error: unknown) {
      await this._handleTransactionError(session, error);
    } finally {
      await this._endSession(session);
    }
  });

  /**
   * @desc    Get all registration permissions
   * @route   GET /api/v1/business/reg-permits
   * @access  Private (Admin)
   * @query   {number} [page=1] - Page number
   * @query   {number} [limit=10] - Items per page
   * @query   {string} [sort=-createdAt] - Sort field and direction
   * @query   {UserRole} [role] - Filter by role
   * @query   {boolean} [hasRegistered] - Filter by registration status
   * @returns {Object} Paginated list of registration permissions
   */
  public getAllRegPermits = AsyncHandler(async (
    req: Request<{}, {}, {}, IRegPermitQueryParams>,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    this._setContext(req, res, next);

    try {
      // 1) Filtering - Create a copy of query params
      const queryObj: Record<string, any> = { ...req.query };
      
      // Remove pagination and sorting fields
      const excludedFields = ['page', 'limit', 'sort'];
      excludedFields.forEach(el => delete queryObj[el]);

      // 2) Convert to MongoDB query syntax
      let queryStr = JSON.stringify(queryObj);
      queryStr = queryStr.replace(/\b(gte|gt|lte|lt)\b/g, match => `$${match}`);

      // 3) Build query
      let query = this.regPermitModel.find(JSON.parse(queryStr));

      // 4) Sorting
      const sortBy = req.query.sort ? req.query.sort.split(',').join(' ') : '-createdAt';
      query = query.sort(sortBy);

      // 5) Pagination
      const page = parseInt(String(req.query.page), 10) || 1;
      const limit = parseInt(String(req.query.limit), 10) || 10;
      const skip = (page - 1) * limit;

      query = query.skip(skip).limit(limit);

      // Execute query
      const regPermits = await query;
      const total = await this.regPermitModel.countDocuments(JSON.parse(queryStr));

      this._sendResponse({
        res,
        statusCode: 200,
        message: 'Registration permissions retrieved successfully',
        data: {
          results: regPermits.length,
          total,
          page,
          pages: Math.ceil(total / limit),
          data: regPermits
        }
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  }); 

  /**
   * @desc    Get a single registration permission by ID
   * @route   GET /api/v1/business/reg-permits/:id
   * @access  Private (Admin)
   * @param   {string} id - Registration permission ID
   * @returns {Object} Registration permission document
   */
  public getRegPermit = AsyncHandler(async (
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    this._setContext(req, res, next);

    try {
      this._validateId(req.params.id);

      const regPermit = await this.regPermitModel.findById(req.params.id);

      if (!regPermit) {
        throw AppError.NotFound('Registration permission not found');
      }

      this._sendResponse({
        res,
        statusCode: 200,
        message: 'Registration permission retrieved successfully',
        data: regPermit
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
 * @desc    Update a registration permission
 * @route   PATCH /api/v1/business/reg-permits/:id
 * @access  Private (Admin)
 * @param   {string} id - Registration permission ID
 * @body    {Object} body - Fields to update
 * @body    {string} [body.email] - New email address (must be unique)
 * @body    {string} [body.phone] - New phone number
 * @body    {UserRole} [body.role] - New role
 * @body    {string} [body.slug] - New business slug (required for BUSINESS_OWNER role)
 * @body    {boolean} [body.hasRegistered] - Update registration status
 * @body    {string} [body.emailPermKey] - Admin permission key (required for BUSINESS_OWNER and ADMIN roles)
 * @returns {Object} Updated registration permission
 * @throws  {AppError.BadRequest} 400 - If invalid data provided
 * @throws  {AppError.Conflict} 409 - If email is already registered or business exists
 * @throws  {AppError.Forbidden} 403 - If permission key is invalid for role change
 * @throws  {AppError.NotFound} 404 - If permission not found
 */
public updateRegPermit = AsyncHandler(async (
  req: Request<{ id: string }, {}, UpdateRegPermRequest>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  this._setContext(req, res, next);
  const session = await this._startSession();

  try {
    await session.startTransaction();

    const permId = req.params.id;
    this._validateId(permId);
    handleNullRequestBody({
      reqBody: req.body,
      customMsg: 'No update data provided.'
    });

    // Get current permission document
    const currentPermit = await this.regPermitModel.findById(permId).session(session);
    if (!currentPermit) {
      throw AppError.NotFound('Registration permission not found');
    }

    // Filter out unwanted fields and validate inputs
    const filteredBody = this._filterUpdateBody(req.body);
    const { email, phone: inputPhone, role, slug } = filteredBody;
    const phone = validators.validatePhoneNumber(inputPhone as string);
    const emailPermKey = req.body.emailPermKey;

    const { 
      isBusinessOwner,
      isAdminForBusiness, 
      BUSINESS_OWNER, 
      ADMIN 
    } = this._getGrandPerms(role as UserRole);

    // Check for email uniqueness if email is being updated
    if (email) {
      const validatedEmail = this._validateEmail(email);
      const existingPermit = await this.regPermitModel.findOne({ 
        email: validatedEmail,
        _id: { $ne: permId }
      }).session(session);
      if (existingPermit) {
        throw AppError.Conflict('This email already has registration permission');
      }
      filteredBody.email = validatedEmail;
    }

    // Validate phone if being updated
    if (phone) {
      this._validatePhone(phone);
    }

    // Handle role changes with same business logic as create
    if (role) {
      this._validateRole(role);
     // const { isBusinessOwner, isAdminForBusiness, BUSINESS_OWNER } = this._getGrandPerms(role);

      // Verify admin access rights for role changes to BUSINESS_OWNER or ADMIN
      if (isBusinessOwner || isAdminForBusiness) {
        if (!emailPermKey || emailPermKey !== config.registration.emailPermKey) {
          throw AppError.Forbidden('Admin permission key required for this role change');
        }
      }

      if (isAdminForBusiness) {
        // For ADMIN role, require slug and check business uniqueness
        if (!slug) {
          throw AppError.BadRequest('Business slug is required for admin permission');
        }

        const validatedSlug = validateAndFormatSlug(slug);
        if (!validatedSlug) {
          throw AppError.BadRequest('Invalid business slug format');
        }

        // Check if slug is already taken by another business
        const existingSlug = await this.regPermitModel.find({
          slug: validatedSlug
        }).session(session);
        
        if (existingSlug.length > 0) {
          throw AppError.Conflict(`Business with slug "${validatedSlug}" already exists`);
        }

        // Check if business with this phone already has an admin
        if (phone) {
          const existingBusiness = await this.regPermitModel.findOne({
            phone,
            role: ADMIN,
            _id: { $ne: permId }
          }).session(session);
          
          if (existingBusiness) {
            throw AppError.Conflict('Business with this admin already exists');
          }
        }

        filteredBody.slug = validatedSlug;
      } else if (isBusinessOwner) {
        // For BUSINESS_OWNER, get slug from existing business permission
        const existingBusinessPerm = await this.regPermitModel.findOne({
          phone,
          role: ADMIN,
          _id: { $ne: permId }
        }).session(session);

        if (!existingBusinessPerm) {
          throw AppError.NotFound('No existing business permission found for granting business owner permssion');
        }
        
        // Check if phone is being used by another business owner
        if (phone) {
          const existingOwner = await this.regPermitModel.findOne({
            phone,
            role: BUSINESS_OWNER,
            _id: { $ne: permId }
          }).session(session);
          
          if (existingOwner) {
            throw AppError.Conflict('Business owner with this phone already exists');
          }
        }

        filteredBody.slug = existingBusinessPerm.slug;
      } else {
        // For other roles, get slug from existing business if phone is provided
        if (phone) {
          const foundBusiness = await this._getBusinessIfExists(phone);
          filteredBody.slug = foundBusiness.slug;
        }
      }
    } else if (slug) {
      // If only slug is being updated (without role change), validate it
      const validatedSlug = validateAndFormatSlug(slug);
      filteredBody.slug = validatedSlug;
    }

    const updatedRegPermit = await this.regPermitModel.findByIdAndUpdate(
      permId,
      filteredBody,
      { new: true, runValidators: true, session }
    );

    if (!updatedRegPermit) {
      throw AppError.NotFound('Registration permission not found');
    }

    await session.commitTransaction();

    this._sendResponse({
      res,
      statusCode: 200,
      message: 'Registration permission updated successfully',
      data: updatedRegPermit
    });
  } catch (error: any) {
    await this._handleTransactionError(session, error);
  } finally {
    await this._endSession(session);
  }
});

  /**
   * @desc    Delete a registration permission
   * @route   DELETE /api/v1/business/reg-permits/:id
   * @access  Private (Admin)
   * @param   {string} id - Registration permission ID
   * @returns {void} 204 No Content
   */
  public deleteRegPermit = AsyncHandler(async (
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    this._setContext(req, res, next);

    const session = await this._startSession();
    try {
      await session.startTransaction();

      this._validateId(req.params.id);

      const regPermit = await this.regPermitModel.findByIdAndDelete(
        req.params.id,
        { session }
      );

      if (!regPermit) {
        throw AppError.NotFound('Registration permission not found');
      }

      await session.commitTransaction();

      this._sendResponse({
        res,
        statusCode: 204,
        message: 'Registration permission deleted successfully'
      });
    } catch (error: any) {
      await this._handleTransactionError(session, error);
    } finally {
      await this._endSession(session);
    }
  });

  private async _startSession(): Promise<ClientSession> {
    return await mongoose.startSession();
  }

  private async _endSession(session: ClientSession): Promise<void> {
    if (session) {
      await session.endSession();
    }
  }

  private async _handleTransactionError(session: ClientSession, error: any): Promise<void> {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    
    this._catchBlockErrors(error);
  }

  /**
   * Filters and validates the update request body
   * @param body The raw request body
   * @returns A sanitized and validated partial IRegPermit object
   */
  private _filterUpdateBody(body: UpdateRegPermRequest): Partial<IRegPermit> {
    const filteredBody: Partial<IRegPermit> = {};
    const allowedFields: (keyof IRegPermit)[] = [
      'email', 'phone', 'role', 'slug', 'hasRegistered'
    ];

    Object.keys(body).forEach(key => {
      if (allowedFields.includes(key as keyof IRegPermit) && body[key as keyof UpdateRegPermRequest] !== undefined) {
        filteredBody[key as keyof IRegPermit] = body[key as keyof UpdateRegPermRequest] as any;
      }
    });

    if (filteredBody.email) {
      filteredBody.email = this._validateEmail(filteredBody.email);
    }

    if (filteredBody.role) {
      filteredBody.role = this._validateRole(filteredBody.role);
    }

    if (filteredBody.phone) {
      this._validatePhone(filteredBody.phone);
    }

    if (filteredBody.slug) {
      filteredBody.slug = validateAndFormatSlug(filteredBody.slug);
    }

    return filteredBody;
  }


  protected _validateRole(role: UserRole, maxLength: number = 350): UserRole {
    if (!role) {
      throw AppError.BadRequest('Role is required');
    }

    const sanitizedRole = sanitizeString(formatString(role, 3));
    
    if (
        (!Object.values(userRoles).includes(sanitizedRole as UserRole)) ||
        ( sanitizedRole.length > maxLength)
    ) {
      throw AppError.BadRequest('Provided role not recognized');
    }

    return sanitizedRole as UserRole;
  }

  private _validateEmail(email: string): string {
    if (!email) {
      throw AppError.BadRequest('Email is required');
    }

    const validEmail = runEmailValidation(email);
    if (!validEmail) {
      throw AppError.BadRequest('Invalid email format');
    }

    return validEmail;
  }

  private _validatePhone(phone: string): void {
    if (!phone) {
      throw AppError.BadRequest('Phone number is required');
    }

    const phoneError = validateMobileNumber(phone);
    if (phoneError) {
      throw AppError.BadRequest(phoneError);
    }
  }

  private async _getBusinessIfExists(phone: string): Promise<IRegPermit> {
    const foundBusiness = await this.regPermitModel.findOne({ phone, role: userRoles.ADMIN });
    return foundBusiness as IRegPermit;
  }

  private _canAccessPermRoutes(targetRole: UserRole, emailPermKey: string): boolean {
    const normalizedTargetRole = this._validateRole(targetRole, 350);
    
    const isNotAdmin = !emailPermKey || emailPermKey.length === 0 ||
                           emailPermKey !== config.registration.emailPermKey;

    //emailPermKey must be provided to grant business_owner and admin (the actual business) permission
    if (isNotAdmin && 
      (normalizedTargetRole === userRoles.BUSINESS_OWNER || 
                    normalizedTargetRole === userRoles.ADMIN))
    {
      throw AppError.Forbidden('Access denied: Admin role required.');
    }

    return true

  }

  private _validateId(id: string): void {
    this._isValidObjectId(id);
  }

}

export default new PermissionController();