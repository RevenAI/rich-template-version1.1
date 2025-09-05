/**
 * @module Constants
 * @description Centralized constants for actions, subjects, and roles with consistent formatting.
 * Provides formatted strings for authorization checks and other application constants.
 *
 * @example
 * // Using in controller authorization
 * staticAuthorizationCheck(req, ControllerConstants.ACTIONS.UPDATE, ControllerConstants.SUBJECTS.USER);
 *
 * @example
 * // Checking user role
 * if (user.role === ControllerConstants.ROLES.TEACHER) {
 *   // Teacher-specific logic
 * }
 */

import { formatString } from '@/utils/helpers/validations.helper';
import { userRoles } from '@/lib/userRoles';
import { Actions, actions, subjects } from '@/services/CASL/authCaslData';
import { ModelNames } from '@/models/dbModels';

//type ACTION = Record<any, Actions>;

/**
 * Formatted action constants for authorization checks
 */
export const ACTIONS = {
  READ: formatString(actions.READ, 3),
  CREATE: formatString(actions.CREATE, 3),
  UPDATE: formatString(actions.UPDATE, 3),
  DELETE: formatString(actions.DELETE, 3),
  MANAGE: formatString(actions.MANAGE, 3),
} as const; //satisfies Record<Actions, string>;

//export type ACTION = typeof ACTIONS[keyof typeof ACTIONS];


/**
 * Canonical subject constants used across the app (frozen for immutability)
 */
export const SUBJECTS = Object.freeze({
  ALL: formatString('All', 4),
  //ADMIN: formatString('Admin', 4),
  USER: formatString(ModelNames.USER, 4),
  BUSINESS_OWNER: formatString(ModelNames.BUSINESS_OWNER, 4),
  CUSTOMER: formatString(ModelNames.CUSTOMER, 4),
  STAFF: formatString(ModelNames.STAFF, 4),

  BUSINESS: formatString(ModelNames.BUSINESS, 4),
  CLIENT_INFO: formatString(ModelNames.CLIENT_INFO, 4),
  REG_PERMIT: formatString(ModelNames.REG_PERMIT, 4),

  ROLE: formatString(ModelNames.ROLE, 4),
  PERMISSION: formatString(ModelNames.PERMISSION, 4),
  USER_PERMISSION: formatString(ModelNames.USER_PERMISSION, 4),

  // Add more as needed
} as const);

/**
 * Formatted user role constants
 */
export const ROLES = {
  ADMIN: formatString(userRoles.ADMIN, 3),
  BUSINESS_OWNER: formatString(userRoles.BUSINESS_OWNER, 3),
  MANAGER: formatString(userRoles.MANAGER, 3),
  CUSTOMER: formatString(userRoles.CUSTOMER, 3),
  STAFF: formatString(userRoles.STAFF, 3),
  // Add more as needed
} as const;

/**
 * Combined constant export for centralized access
 */
const ControllerConstants = {
  ACTIONS,
  SUBJECTS,
  ROLES,
};

export default ControllerConstants;
