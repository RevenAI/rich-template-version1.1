import { userRoles } from "@/lib/userRoles";
import { Actions, subjects, Subjects } from "@/services/CASL/authCaslData";
import { Request, Response, NextFunction } from 'express';
import { AppError } from "@/utils/tools/appError";
import { logEnvBasedMsg } from "@/utils/helpers/logEnvBasedMsg.helper";
import { AuthUser, UserRole } from "@/types/users/IUsers.type";
import userTools from "@/utils/helpers/others/userTools.helper";

interface RestrictedPrivileges {
    [role: string]: {
        restrictedSubjects: Subjects[];
    };
}

/**
 * Static, role-based configuration of restricted privileges.
 *
 * This map defines which subjects (resources) are off-limits for certain roles
 * in static authorization checks, regardless of dynamic permission systems like CASL.
 *
 * The restriction applies unless the user has elevated privileges
 * (e.g., is a master admin).
 *
 * **Key points:**
 * - Keys represent user roles (e.g., `userRoles.ADMIN`).
 * - Each role maps to a set of subjects that are restricted for that role.
 * - Restrictions are enforced by `isRestrictedAction` and `staticAuthorizationCheck`.
 * - This configuration is intended to be extended as new roles or subjects are introduced.
 *
 * @constant
 * @type {RestrictedPrivileges}
 *
 * @property {string[]} restrictedSubjects - An array of `Subjects` that the role cannot access.
 *
 * @example
 * RESTRICTED_PRIVILEGES[userRoles.ADMIN] = {
 *   restrictedSubjects: [subjects.ADMIN]
 * };
 *
 * @example
 * // Adding a restriction for a new role:
 * RESTRICTED_PRIVILEGES[userRoles.MANAGER] = {
 *   restrictedSubjects: [subjects.ADMIN, subjects.FINANCE]
 * };
 */
const RESTRICTED_PRIVILEGES: RestrictedPrivileges = {
    [userRoles.ADMIN]: {
        restrictedSubjects: [subjects.ADMIN]
    }
    // Other restricted role mappings can be added here
};

/**
 * Determines whether a specific action on a given subject is statically restricted
 * for a particular user role, based on predefined `RESTRICTED_PRIVILEGES`.
 *
 * This function performs a simple lookup against a hardcoded privilege map,
 * without considering dynamic permission systems like CASL.
 *
 * **Logic flow:**
 * 1. Looks up the restriction configuration for the given `userRole`.
 * 2. If no restrictions exist for the role, returns `false`.
 * 3. If the `subject` is in the role's restricted subject list, returns `true`.
 *
 * @param {string} userRole - The user's role key (e.g., `'ADMIN'`).
 * @param {string} action - The attempted action (e.g., `'create'`, `'read'`, `'update'`, `'delete'`).
 *   *Note:* The `action` parameter is accepted for signature compatibility but is not currently used
 *   in restriction matching (restrictions are subject-based only).
 * @param {Subjects} subject - The target subject/resource (e.g., `Subjects.User`, `Subjects.Project`).
 *
 * @returns {boolean} `true` if the subject is restricted for the role, otherwise `false`.
 *
 * @example
 * isRestrictedAction('ADMIN', 'delete', Subjects.Admin); // true if Admin is restricted for ADMIN role
 *
 * @example
 * isRestrictedAction('USER', 'read', Subjects.Admin); // false if USER has no restrictions
 */
function isRestrictedAction(userRole: string, action: string, subject: Subjects): boolean {
    const restrictions = RESTRICTED_PRIVILEGES[userRole];
    if (!restrictions) return false;
    
    return restrictions.restrictedSubjects.includes(subject);
}

/**
 * Performs static (hard-coded) authorization checks before CASL dynamic permission evaluation.
 *
 * This function enforces non-configurable, role-based restrictions defined in
 * `RESTRICTED_PRIVILEGES`. It is intended as a fast, pre-CASL safeguard against
 * actions that should never be allowed for certain roles, regardless of dynamic permissions.
 *
 * **Logic flow:**
 * 1. Ensures the current user has a valid role.
 * 2. Skips all restrictions if the user is a **master admin** (`req.user.isMaster`).
 * 3. Checks the user's role against `RESTRICTED_PRIVILEGES` for the given subject.
 * 4. Throws an error if the action is statically restricted for that role.
 *
 * @param {import('express').Request} req - Express request object containing `user` populated with `AuthUser`.
 * @param {string} action - The action being attempted (e.g., `'create'`, `'update'`, `'delete'`).
 * @param {Subjects} subject - The subject/resource being accessed (e.g., `Subjects.User`).
 *
 * @throws {AppError.Forbidden}
 * - If the user has no valid role.
 * - If the action is restricted for the given role and subject.
 *
 * @example
 * // In a route handler
 * staticAuthorizationCheck(req, 'delete', Subjects.User);
 *
 * @example
 * // Common usage inside an authorization middleware
 * actions.forEach(a => staticAuthorizationCheck(req, a, Subjects.Project));
 */
function staticAuthorizationCheck(req: Request, action: string, subject: Subjects): void {
    const currentUser = req.user as AuthUser;
    const currentUserRole = currentUser.role as UserRole;
    
    if (!currentUserRole) {
        throw AppError.Forbidden(logEnvBasedMsg(
            'Missing user role in authorization check',
            'Access denied: Invalid session'
        ));
    }

    // Skip check only if user is a master admin
    if (userTools.isMasterAdmin(currentUser)) {
        return;
    }

    if (isRestrictedAction(currentUserRole, action, subject)) {
        throw AppError.Forbidden(logEnvBasedMsg(
            `Action "${action}" on "${subject}" is restricted for non-master ${currentUserRole}`,
            'Access denied: Insufficient privileges'
        ));
    }
}

/**
 * Express middleware factory for performing both static and CASL-based authorization checks.
 *
 * Supports fine-grained permissions by allowing optional `subjectInstance` and `field` arguments
 * for contextual and field-level access control.
 *
 * **Order of checks:**
 * 1. **Static restrictions** — Enforces hard-coded role/subject limitations via `staticAuthorizationCheck`.
 * 2. **CASL dynamic checks** — Uses the `req.ability` instance to verify the requested action(s)
 *    against the provided subject, optional resource instance, and optional field.
 *
 * @param {Actions | Actions[]} action - Action or list of actions to authorize (e.g. `'read'`, `'update'`).
 * @param {Subjects} subject - The target subject/resource type (e.g. `'User'`, `'Post'`).
 * @param {unknown} [subjectInstance] - Optional resource instance for contextual checks (e.g. a specific user document).
 * @param {string} [field] - Optional field name for field-level access control (e.g. `'email'`).
 *
 * @returns {import('express').RequestHandler} An Express middleware function that:
 * - Throws `AppError.Forbidden` if the user is not allowed to perform the given action(s).
 * - Throws `AppError.InternalServerError` if `req.ability` is not initialized.
 *
 * @example
 * // Basic subject check
 * app.get('/users', authorize('read', Subjects.User), handler);
 *
 * @example
 * // Multiple actions allowed
 * app.post('/users', authorize(['create', 'update'], Subjects.User), handler);
 *
 * @example
 * // With subject instance for contextual check
 * app.get('/users/:id', authorize('read', Subjects.User, reqUserDoc), handler);
 *
 * @example
 * // With field-level restriction
 * app.patch('/users/:id/email', authorize('update', Subjects.User, reqUserDoc, 'email'), handler);
 */
function authorize(
  action: Actions | Actions[],
  subject: Subjects,
  subjectInstance?: any,
  field?: string
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actions = Array.isArray(action) ? action : [action];

      // Always run static checks against the subject type
      actions.forEach(a => {
        staticAuthorizationCheck(req, a, subject);
      });

      if (!req.ability) {
        throw AppError.InternalServerError('Authorization system not initialized');
      }

      const ability = req.ability;
      const allowed = actions.some(a => {
        // If a subject instance is provided, prefer it in CASL checks
        if (subjectInstance) {
          return field
            ? ability.can(a as Actions, subjectInstance, field)
            : ability.can(a as Actions, subjectInstance);
        }

        // Otherwise, fall back to subject type
        return field
          ? ability.can(a as Actions, subject, field)
          : ability.can(a as Actions, subject);
      });

      if (!allowed) {
        const actionString = actions.join(' or ');
        const target =
          subjectInstance
            ? `${subject} instance`
            : `"${subject}"`;
        const fieldInfo = field ? ` (field: "${field}")` : '';
        throw AppError.Forbidden(logEnvBasedMsg(
          `CASL: Action "${actionString}" not allowed on ${target}${fieldInfo}`,
          'Access denied'
        ));
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}


export {
    isRestrictedAction,
    staticAuthorizationCheck,
    authorize
};