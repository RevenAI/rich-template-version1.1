import config, { isDevMode, isProdMode } from "@/config/appConfig";
import { AppError } from "../tools/appError";
import { logEnvBasedMsg } from "./logEnvBasedMsg.helper";
import { Request } from "express";
import { formatString, sanitizeString, StringFormat } from "./validations.helper";
import { userRoles } from "@/lib/userRoles";
import { UserRole } from "@/types/users/IUsers.type";
import { ModelNames } from "@/models/dbModels";

/**
 * Keys used to reference known server modes.
 */
export const devKey = config.server.modeKey.dev;
export const prodKey = config.server.modeKey.prod;

/**
 * Checks if the application is running in development or production mode.
 *
 * @param modeKey - The mode key to check against (e.g., `devKey` or `prodKey`).
 * @returns `true` if the current environment matches the specified mode key.
 *
 * @example
 * if (getEnvMode(devKey)) {
 *   console.log('Running in development mode');
 * }
 */
export const getEnvMode = (modeKey: string): boolean => {
  switch (modeKey) {
    case devKey:
      return isDevMode;
    case prodKey:
      return isProdMode;
    default:
      return false;
  }
};

/**
 * Logs a message to the console only in development mode.
 * It can accept a string or an object and formats the log message.
 *
 * @param message - The message to log (either a string or an object).
 */
// Check if the environment is development
export type LogType = void | string | object;
export const logInDevMode = (message: string | object): LogType => {
  if (isDevMode) {
    const timestamp = new Date().toISOString();
    const logLevel = 'INFO';
    
    if (typeof message === 'string') { 
      console.log(
        `\x1b[36m[${timestamp}] [${logLevel}] [DEV LOG]:\x1b[0m ${message}`
      );
    } else if (typeof message === 'object') {
      console.log(
        `\x1b[36m[${timestamp}] [${logLevel}] [DEV LOG]:\x1b[0m`,
        JSON.stringify(message, null, 2)
      );
    }
  }
};

/**
 * @desc    Extracts and validates a user role from request headers
 * @param   {Object} req - Express request object
 * @returns {string} Validated user role (lowercased)
 * @throws  {AppError} 400 - If role is missing or invalid
 * @example
 * const userRole = getUserRoleFromRequestHeader(req, next);
 */
export const getUserRoleFromRequestHeader = (req: Request) => { 
  if (!req.headers) throw AppError.BadRequest(logEnvBasedMsg(
    '[getUserRoleFromRequestHeader] req object is required', 
    'Something went wrong. Try again later.'
  ));

  const roleHeader = req.headers[config.user.userRoleKey];

  if (!roleHeader || typeof roleHeader !== 'string') {
    throw AppError.BadRequest(logEnvBasedMsg(
      'Missing or invalid user role header.',
      'Something went wrong. Please try again later.'
    ));
  }

  const userRole = sanitizeString(formatString(roleHeader, 3)) as UserRole;

  if (!Object.values(userRoles).includes(userRole)) {
    throw AppError.BadRequest(logEnvBasedMsg(
      'Invalid user role value in header.',
      'Something went wrong. Please try again later.'
    ));
  }

  return userRole;
};

/**
 * @desc    Extracts and validates values from request headers
 * @param   {Request} req - Express request object
 * @param   {string|string[]} valueKeys - Key or keys to extract from headers
 * @param   {Object} [options] - Optional configuration
 * @param   {any[]} [options.checkValue] - Values to validate against (optional)
 * @param   {boolean} [options.required=true] - Whether the value is required
 * @param   {number} [options.formatLevel=3] - Formatting level for string values
 * @returns {string|object} Single value or object with multiple values
 * @throws  {AppError} 400 - If values are missing or invalid
 * @example
 * // Get single value
 * const userRole = getValuesFromRequestHeader(req, 'x-user-role', {
 *   checkValue: Object.values(userRoles)
 * });
 * 
 * @example
 * // Get multiple values
 * const { role, locale } = getValuesFromRequestHeader(req, ['x-user-role', 'x-locale'], {
 *   checkValue: {
 *     'x-user-role': Object.values(userRoles),
 *     'x-locale': ['en', 'es', 'fr']
 *   }
 * });
 */
export const getValuesFromRequestHeader = (
  req: Request,
  valueKeys: string | string[],
  options: {
    checkValue?: any[] | Record<string, any[]>;
    required?: boolean;
    formatLevel?: StringFormat;
  } = {}
) => {
  const {
    checkValue,
    required = true,
    formatLevel = 3
  } = options;

  if (!req.headers) {
    throw AppError.BadRequest(logEnvBasedMsg(
      '[getValuesFromRequestHeader] Request object is required',
      'Something went wrong. Try again later.'
    ));
  }

  // Handle single key or multiple keys
  const keys = Array.isArray(valueKeys) ? valueKeys : [valueKeys];
  const result: Record<string, string | string[]> = {};

  for (const key of keys) {
    const headerValue = req.headers[key];

    // Check if value exists
    if (required && !headerValue) {
      throw AppError.BadRequest(logEnvBasedMsg(
        `Missing header value for: ${key}`,
        'Something went wrong. Please try again later.'
      ));
    }

    // Process the value if it exists
    if (headerValue) {
      // Handle string or string[] header values
      if (Array.isArray(headerValue)) {
        result[key] = headerValue.map(val => 
          sanitizeString(formatString(String(val), formatLevel))
        );
      } else {
        result[key] = sanitizeString(formatString(String(headerValue), formatLevel));
      }

      // Validate against checkValue if provided
      if (checkValue) {
        const validValues = Array.isArray(checkValue) 
          ? checkValue 
          : checkValue[key];

        if (validValues) {
          const valuesToCheck = Array.isArray(result[key]) 
            ? result[key] as string[]
            : [result[key] as string];

          for (const value of valuesToCheck) {
            if (!validValues.includes(value)) {
              throw AppError.BadRequest(logEnvBasedMsg(
                `Invalid value for ${key}: ${value}`,
                'Something went wrong. Please try again later.'
              ));
            }
          }
        }
      }
    }
  }

  // Return appropriate value based on input
 if (Array.isArray(valueKeys)) {
   return result;
 } else {
   return result[valueKeys] as string | string[];
 }

};

/**
 * Returns the model name string corresponding to a given user role.
 * @param role User role (e.g. 'customer', 'admin') in lowercase
 * @returns Model name (e.g. 'Customer', 'Staff') or 'Unknown User Model' if not matched
 */
export const getModelNameFromRole = (
  role: UserRole
): (typeof ModelNames)[keyof typeof ModelNames] | undefined => {
  const roleToModelKeyMap: Partial<Record<UserRole, keyof typeof ModelNames>> = {
    user: 'USER',
    admin: 'STAFF',
    business_owner: 'BUSINESS_OWNER',
    manager: 'STAFF',
    customer: 'CUSTOMER',
    staff: 'STAFF',
  };

  const modelKey = roleToModelKeyMap[role];
  return modelKey ? ModelNames[modelKey] : undefined;
};



