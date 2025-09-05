import config from "@/config/appConfig";
import { AppError } from "@/utils/tools/appError";
import { __debug } from "../others/debuggingConfig";

const HOST = config.redis.host;
const PORT = Number(config.redis.port);

//logging
console.log('[getRedisURL]', {
  HOST,
  PORT
});

/**
 * Returns a Redis connection string in the format `redis://host:port`.
 */
export const getRedisUrl = (): string => {
  if (!HOST) {
  __debug('[getRedisURL] Missing redis configuration context in .env: HOST and PORT are required.');
    throw AppError.NotFound('Missing redis configuration context in .env: HOST not found but required.');
  }

  if (!PORT || isNaN(PORT)) {
  __debug('[getRedisURL] Invalid or Missing redis configuration context in .env: Valid PORT not found for redis but required.');
    throw AppError.NotFound('Invalid or Missing redis configuration context in .env: Valid PORT not found for redis but required.');
  }

  __debug('[getRedisURL] REDIS PORT and HOST successfully retrieved!!.');
  return `redis://${HOST}:${PORT}`;
}
