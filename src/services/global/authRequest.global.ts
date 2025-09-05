import { NextFunction, Request, Response } from 'express';
import { AppError } from '@/utils/tools/appError';
import BaseController from '@/controllers/base/Base.controller';
import { actions, subjects, Subjects } from '@/services/CASL/authCaslData';
import c from '@/lib/constants';
import { ModelName } from '@/types/business/business.type';
import { ModelNames } from '@/models/dbModels';
import { AuthorizeRequestOptions } from '@/types/users/user.type';
import userTools from '@/utils/helpers/others/userTools.helper';
import { userRoles } from '@/lib/userRoles';
import { flags } from '@/lib/common.lib';
import { UserRole } from '@/types/users/IUsers.type';

/**
 * Options for authorizing a request
 * @typedef {Object} AuthorizeRequestOptions
 * @property {string[]} requiredRoles - Array of role strings that can access the endpoint (top-level check before CASL)
 * @property {Actions} action - The CASL action to authorize (e.g., 'create', 'read', 'update', 'delete')
 * @property {Subjects} [subject] - The primary resource/subject to check permissions against
 * @property {any} [subjectInstance] - Optional instance of the subject for field-level permission checks
 * @property {any} [context] - Additional context data for permission evaluation
 * @property {boolean} [checkStatus=true] - Whether to validate user status (blocks suspended users from write actions)
 * @property {string[]} [secondaryResources=[]] - Additional resources to check permissions for
 */

export interface AdminAuthorizeRequestOptions {
  requiredRoles?: UserRole[];
  checkStatus?: boolean;
}

/**
 * Abstract base class for handling request authorization with CASL
 * @abstract
 * @extends BaseController
 */
class AuthRequest extends BaseController {
  /**
   * Creates an instance of AuthRequest
   * @param {ModelName} modelName - The name of the model this controller handles
   */
  constructor(modelName: ModelName) {
    super(modelName);
  }

/**
 * Centralized authorization middleware that enforces all app-level
 * authorization policies in one unified method.
 * 
 * This method consolidates multiple authorization layers, including:
 * - User authentication and presence check
 * - Role-based access control (RBAC) against required roles
 * - User status validation (e.g., suspension restrictions)
 * - CASL ability checks for fine-grained action and resource permissions
 * - Validation of primary and secondary resource permissions
 * 
 * Using this method helps avoid repetitive, scattered authorization
 * checks by encapsulating them into a single reusable function.
 *
 * @param {AuthorizeRequestOptions} options - Configuration for authorization
 * @param {string[]} options.requiredRoles - Roles allowed to access the resource (non-empty array)
 * @param {Actions} options.action - Action to authorize (e.g., 'read', 'update', 'delete')
 * @param {Subjects} [options.subject] - Primary subject/resource to authorize against (optional)
 * @param {object} [options.subjectInstance=null] - Optional instance of the subject for CASL checks
 * @param {object} [options.context=null] - Additional context passed to CASL ability checks
 * @param {boolean} [options.checkStatus=true] - Whether to restrict suspended users from non-read actions
 * @param {Subjects[]} [options.secondaryResources=[]] - Additional subjects to verify permissions against
 * @param {Request} req - Express request object, expected to have user and ability properties
 * @param {Response} res - Express response object
 * @param {NextFunction} next - Express next middleware function
 *
 * @returns {Promise<void>} Resolves if authorization passes; otherwise calls next() with error.
 *
 * @throws {AppError} Throws or passes errors related to authorization failures.
 *
 * @example
 * // Example 1: Basic role and action check with subject instance
 * await this._authorizeRequest({
 *   requiredRoles: ['admin', 'editor'],
 *   action: 'update',
 *   subject: 'Article',
 *   subjectInstance: articleInstance
 * }, req, res, next);
 *
 * @example
 * // Example 2: Role check with suspended user restriction and secondary resources
 * await this._authorizeRequest({
 *   requiredRoles: ['business_owner'],
 *   action: 'delete',
 *   subject: 'Order',
 *   checkStatus: true,
 *   secondaryResources: ['Invoice', 'Payment']
 * }, req, res, next);
 */
  public async _authorizeRequest(
    options: AuthorizeRequestOptions,
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    // Set controller context
    this._setContext(req, res, next);
    this._setRequestContext(req);

    if (!req.user) {
      throw AppError.Unauthorized('Unauthorized access: Login and try again.');
    }

    // Destructure with defaults
    const { 
      requiredRoles, 
      action,
      subject,
      subjectInstance = null,
      context = null,
      checkStatus = true,
      secondaryResources = []
    } = options;

    try {
      // Validate required parameters
      if (!Array.isArray(requiredRoles) || requiredRoles.length === 0) {
        return next(AppError.BadRequest(this._clientEnvBasedMsg(
          'requiredRoles must be a non-empty array', 
          'Validation error: Missing required configuration setup'
        )));
      }

      // Validate roles
      const forbiddenRoles = requiredRoles.filter(r => !Object.values(c.ROLES).includes(r));
      if (forbiddenRoles.length > 0) {
        return next(AppError.BadRequest(`${forbiddenRoles.join(',')} ${
          forbiddenRoles.length === 1 ? 'does' : 'do'
        } not match any of the defined system roles.`));
      }

      // Role permission check
      if (!await this._isPermitted(requiredRoles)) {
        return next(AppError.Forbidden(this._clientEnvBasedMsg(  
          `Access denied: ${requiredRoles.join('|')} privileges required.`,
          'Access denied: Insufficient privileges'
        )));
      }

      if (!action || typeof action !== 'string') {
        return next(AppError.BadRequest(this._clientEnvBasedMsg(
          'action must be a valid string', 
          'Validation error: Missing required configuration setup'
        )));
      }

      // Validate subject if provided
      if (subject) {
        const forbiddenSubjects = !Object.values(subjects).includes(subject);
        if (forbiddenSubjects) {
          return next(AppError.BadRequest(`Subject ${subject} does not match any of the defined system models.`));
        }
      }

      // Check user status if enabled - allow only read access for user if suspended
      if (checkStatus && req.user.isSuspended && action !== actions.READ) {
        userTools.checkUserIsSuspendedOrBlocked(req.user);
      }

      // Main resource permission check
      if (subject && !await this._can(action, subject, subjectInstance, context)) {
        return next(AppError.Forbidden(this._clientEnvBasedMsg(
          `Cannot ${action} ${subject} resources`,
          'Access denied: You lack required permissions'
        )));
      }

      // Secondary resources CASL verification
      for (const resource of secondaryResources) {
        if (!await this._can(action, resource as Subjects)) {
          return next(AppError.Forbidden(this._clientEnvBasedMsg(
            `Cannot ${action} ${resource} resources`,
            'Access denied: You lack required permissions'
          )));
        }
      }
    } catch (error) {
      if (error instanceof AppError) {
        return next(error);
      }
      return next(AppError.InternalServerError('An unexpected error occurred'));
    }
  }

 /**
 * Authorizes an incoming request to ensure it meets admin-level access requirements.
 *
 * This method:
 * 1. Initializes the request context and business-specific context.
 * 2. Verifies the requester has admin permissions.
 * 3. Checks that their role is in the allowed `requiredRoles` list.
 * 4. Optionally validates the user's account status (not suspended/blocked).
 *
 * Throws a `Forbidden` `AppError` if the user lacks required privileges.
 *
 * @public
 * @async
 * @param {Request} req - Express request object containing user and context data.
 * @param {Response} res - Express response object.
 * @param {NextFunction} next - Express next middleware function.
 * @param {AdminAuthorizeRequestOptions} options - Additional authorization options.
 * @param {UserRole[]} [options.requiredRoles=[userRoles.ADMIN]] - Allowed roles for access.
 * @param {boolean} [options.checkStatus=true] - Whether to verify if the user is active and not suspended/blocked.
 *
 * @example
 * // Restrict route to Admins only
 * router.get(
 *   '/admin-dashboard',
 *   (req, res, next) => controller._authorizeAdminRequest(req, res, next, {}),
 *   controller.getAdminDashboard
 * );
 *
 * @example
 * // Allow both Admins and SuperAdmins, skip status check
 * router.post(
 *   '/manage-users',
 *   (req, res, next) => controller._authorizeAdminRequest(req, res, next, {
 *     requiredRoles: [userRoles.ADMIN, userRoles.SUPER_ADMIN],
 *     checkStatus: false
 *   }),
 *   controller.manageUsers
 * );
 *
 * @example
 * // Restrict route to SuperAdmins only
 * router.delete(
 *   '/critical-operation',
 *   (req, res, next) => controller._authorizeAdminRequest(req, res, next, {
 *     requiredRoles: [userRoles.SUPER_ADMIN]
 *   }),
 *   controller.deleteCriticalData
 * );
 */
public async _authorizeAdminRequest(
  req: Request,
  res: Response,
  next: NextFunction,
  { requiredRoles = [userRoles.ADMIN], checkStatus = true }: AdminAuthorizeRequestOptions
) {
  this._setContext(req, res, next);

  if (!req.user) {
    throw AppError.BadRequest('User authentication context not found');
  }

  this._hasAdminPermission();

  // Role permission check
  if (!(await this._isPermitted(requiredRoles))) {
    return next(
      AppError.Forbidden(
        this._clientEnvBasedMsg(
          `Access denied: ${requiredRoles.join('|')} privileges required.`,
          'Access denied: Insufficient privileges'
        )
      )
    );
  }

  // Optional status check
  if (checkStatus) {
    userTools.checkUserIsSuspendedOrBlocked(req.user);
  }
}


}

export const authRequest = new AuthRequest(ModelNames.USER);
export default AuthRequest;