import { isDevMode, isProdMode, isTestMode } from '@/config/appConfig';
import { AppError } from '@/utils/tools/appError';

/**
 * Returns a message based on the current environment (production, development, or test).
 *
 * @param othersMsg - The message to return in development or test environments.
 * @param productionMsg - The message to return in the production environment.
 * @returns The appropriate message based on the current environment.
 * @throws AppError - If either of the provided messages is not a string.
 */
export function logEnvBasedMsg(
  othersMsg: string,
  productionMsg: string
): string {
  if (typeof othersMsg !== 'string' || typeof productionMsg !== 'string') {
    throw AppError.BadRequest('Error: Both messages must be strings.');
  }

  if (isProdMode) {
    return productionMsg;
  } else if (isDevMode || isTestMode) {
    console.log(othersMsg);
    return othersMsg;
  }

  // Fallback in case environment is unknown
  return productionMsg;
}
