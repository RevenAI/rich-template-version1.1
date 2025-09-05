import { MongoAbility, Subject } from '@casl/ability';
import { ForbiddenError } from '@casl/ability';
import { Actions, subjects, Subjects } from '../authCaslData';
import { userRolesValues } from '@/lib/userRoles';
import { AppError } from '@/utils/tools/appError';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';
import { formatString } from '@/utils/helpers/validations.helper';
import { isDevMode } from '@/config/appConfig';
import { UserRole } from '@/types/users/IUsers.type';

// Types
type SubjectResolver<T = Subject> = (context: any) => T;

/**
 * ROLE-based helper service (No CASL) — Used at a top level for synchronous role checks.
 *
 * This is the **sync** version of the role check helper:
 * - Preferred for **pure permission checks** where roles are already in memory.
 * - Does **not** perform any database or network calls.
 * - Ideal for use in **performance-critical** code paths like middleware or
 *   synchronous request validations.
 *
 * @param {UserRole[]} requiredRoles - Array of roles that have permission to perform the action.
 * Must contain at least one valid role from `userRolesValues`.
 *
 * @param {UserRole | UserRole[]} userRoles - The current user's role(s) to check against.
 * Can be a single role or an array if a user has multiple.
 *
 * @returns {boolean} Returns `true` if the user has at least one of the `requiredRoles`.
 *
 * @throws {AppError} If:
 * - `requiredRoles` or `userRoles` is missing or not an array (when required).
 * - One or more roles are invalid.
 * - The user does not have the required role(s).
 *
 * @example
 * // Example: Single role check
 * hasPermission(['ADMIN'], 'ADMIN'); // ✅ true
 *
 * @example
 * // Example: Multi-role user
 * hasPermission(['ADMIN', 'MODERATOR'], ['USER', 'ADMIN']); // ✅ true
 *
 * @example
 * // Example: Access denied
 * hasPermission(['ADMIN'], 'USER'); // ❌ throws AppError.Forbidden
 *
 * @example
 * // Example: Invalid role values
 * hasPermission(['SUPERADMIN'], 'ADMIN'); // ❌ throws AppError.BadRequest
 */
function hasPermission(requiredRoles: UserRole[], userRoles: UserRole | UserRole[]): boolean {
  // Input validation
  if (!Array.isArray(requiredRoles)) {
    throw AppError.BadRequest('requiredRoles must be an array');
  }

  if (requiredRoles.length === 0) {
    throw AppError.BadRequest('requiredRoles cannot be empty');
  }

  // Normalize and validate roles
  const userRolesArray = Array.isArray(userRoles) ? userRoles : [userRoles];
  if (userRolesArray.length === 0) {
    throw AppError.BadRequest('userRoles cannot be empty');
  }

  // Check role validity
  const validateRoles = (roles: UserRole[], type: string) => {
    const invalid = roles.filter(role => !userRolesValues.includes(role));
    if (invalid.length > 0) {
      throw AppError.BadRequest(
        `Invalid ${type} roles: ${invalid.join(', ')}. ` +
        `Valid roles: ${userRolesValues.join(', ')}`
      );
    }
  };
  
  validateRoles(requiredRoles, 'required');
  validateRoles(userRolesArray, 'user');

  // Permission check
  if (!requiredRoles.some(role => userRolesArray.includes(role))) {
    throw AppError.Forbidden(logEnvBasedMsg(
      `Access denied: Permission required: ${requiredRoles.join(' or ')}`,
      `Required: ${requiredRoles.join(' or ')} | Your roles: ${userRolesArray.join(', ')}`
    ));
  }

  return true;
}

/**
 * ROLE-based helper service (No CASL) — Used at a top level for quick role checks.
 *
 * This is the **async** version of `hasPermission`:
 * - Useful when role verification involves **dynamic checks** (e.g., from a database or external service).
 * - Can be extended to perform **caching** or **multi-source validation**.
 * - Ideal for authorization in route guards, middleware, or service-layer functions.
 *
 * @async
 * @param {UserRole[]} requiredRoles - Array of roles allowed to perform the action.
 * @param {UserRole | UserRole[]} userRoles - The current user's role(s) to check against.
 * Can be a single role or an array of roles if a user has multiple.
 *
 * @returns {Promise<boolean>} Resolves to `true` if the user has at least one of the `requiredRoles`,
 * otherwise it rejects with an error (if you choose to throw) or returns `false`.
 *
 * @throws {AppError} If:
 * - `requiredRoles` or `userRoles` is missing or invalid.
 * - Permission is denied (depending on your internal implementation).
 *
 * @example
 * // Example: Basic single-role check
 * await hasPermissionAsync(['ADMIN'], 'ADMIN'); // ✅ true
 *
 * @example
 * // Example: Multi-role user
 * await hasPermissionAsync(['ADMIN', 'MODERATOR'], ['USER', 'ADMIN']); // ✅ true
 *
 * @example
 * // Example: Denied access
 * await hasPermissionAsync(['ADMIN'], 'USER'); // ❌ false (or throw)
 *
 * @example
 * // Example: Extended with DB role validation
 * const userRoles = await fetchUserRolesFromDB(userId);
 * await hasPermissionAsync(['EDITOR'], userRoles);
 */
async function hasPermissionAsync(requiredRoles: UserRole[], userRoles: UserRole | UserRole[]): Promise<boolean> {
  // Can add async logic here if needed
  return hasPermission(requiredRoles, userRoles);
};

/**
 * CASL-based helper for checking user permissions.
 *
 * Supports:
 * - Basic subject-based checks (e.g., "can read User")
 * - Subject instance checks for ownership/resource-level rules
 * - Optional field-level checks for fine-grained permissions
 *
 * @param {MongoAbility} ability - CASL `MongoAbility` instance representing the current user's permissions.
 * @param {Actions} action - Action to check (e.g., `'read'`, `'update'`, `'delete'`).
 * @param {Subjects | string} subject - The subject type or name (e.g., `'User'`, `'Post'`, or `subjects.ALL`).
 * @param {any | SubjectResolver} [subjectInstance] - Optional instance of the subject, or a resolver function
 * that returns the instance dynamically from the `context`.
 * @param {any} [context={}] - Context object (e.g., Express `req`) passed to the subject resolver.
 * @param {string} [field] - Optional field name for field-level permission checks.
 * @returns {boolean} Returns `true` if the action is permitted, otherwise throws.
 *
 * @throws {AppError} If `ability` is missing.
 * @throws {ForbiddenError} If permission is denied.
 *
 * @example
 * // Example: Basic subject-based check
 * checkIsPermitted(ability, 'read', 'User');
 *
 * @example
 * // Example: Instance-level check
 * const post = await Post.findById(postId);
 * checkIsPermitted(ability, 'update', 'Post', post);
 *
 * @example
 * // Example: Field-level check
 * checkIsPermitted(ability, 'update', 'User', userInstance, {}, 'email');
 *
 * @example
 * // Example: Using a subject resolver with request context
 * checkIsPermitted(
 *   ability,
 *   'delete',
 *   'Post',
 *   (ctx) => ctx.post, // subject resolver
 *   { post: postInstance }
 * );
 */
function checkIsPermitted(
  ability: MongoAbility,
  action: Actions,
  subject: Subjects | string,
  subjectInstance?: any | SubjectResolver,
  context: any = {},
  field?: string
): boolean {
  if (!ability) {
    throw AppError.InternalServerError('Ability instance is required');
  }

  const formattedAction = formatString(action, 3); //ensure action is always in lowercase
  const formattedSubject =
    subject === subjects.ALL ? formatString(subject, 3) : formatString(subject, 4); //ensure subject is always in title case except ALL that's fix to lowercase

  // Resolve instance or fallback to subject name
  const resolvedSubject =
    typeof subjectInstance === 'function'
      ? (subjectInstance as SubjectResolver)(context)
      : subjectInstance ?? formattedSubject;

  // Debug log
  if (isDevMode) {
    console.log('[checkIsPermitted]', {
      action: formattedAction,
      subject: formattedSubject,
      resolvedSubject,
      field,
    });
  }

  // Run permission check
  const isAllowed = field
    ? ability.can(formattedAction, resolvedSubject, field)
    : ability.can(formattedAction, resolvedSubject);

  if (!isAllowed) {
    const resolvedLabel =
      typeof resolvedSubject === 'string'
        ? resolvedSubject
        : resolvedSubject?.constructor?.name || '[Object]';

    throw ForbiddenError.from(ability).setMessage(
      `Not authorized to ${formattedAction} ${field ? `${field} of ` : ''}${resolvedLabel}`
    );
  }

  return true;
}


export {
  hasPermission,       // Synchronous version
  hasPermissionAsync,  // Async version when needed
  checkIsPermitted      // CASL specific ability check
};

export type {
  SubjectResolver
};