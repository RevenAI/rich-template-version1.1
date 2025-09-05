import { AppError } from '@/utils/tools/appError';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';

/**
 * Check if a user has the required permission.
 * @param requiredRoles - Array of roles required for the operation.
 * @param userRoles - User's roles, can be a string or an array of strings.
 * @returns Returns true if the user has permission, otherwise throws an error.
 */
export function hasPermission(
  requiredRoles: string[],
  userRoles: string | string[]
): boolean {
  if (!Array.isArray(requiredRoles) || requiredRoles.length === 0) {
    throw new Error('[hasPermission] Invalid requiredRoles: must be a non-empty array.'); 
  }

  if (!userRoles || (Array.isArray(userRoles) && userRoles.length === 0)) {
    throw new Error('[hasPermission] Invalid userRoles: must be a string or a non-empty array.');
  }

  const userRolesArray = Array.isArray(userRoles) ? userRoles : [userRoles];
  const hasRequiredPermission = requiredRoles.some(role =>
    userRolesArray.includes(role)
  );

  if (!hasRequiredPermission) {
    throw AppError.Unauthorized(
      logEnvBasedMsg(
        '[hasPermission] User lacks required role(s)',
        'Access denied: You are not authorized to perform this action.'
      )
    );
  }

  return true;
}
