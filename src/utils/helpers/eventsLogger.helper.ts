/**
 * Event Logger Helper
 *
 * Logs application events to a file under `/src/logs/`.
 * Each log includes a timestamp, UUID, and clearly formatted content with separators.
 *
 * Supports plain string logs or structured object logs.
 * Automatically creates the `logs` directory if it doesn't exist.
 *
 * Example usage:
 *
 * ```ts
 * import { eventsLoggerHelper, logDir } from '@/utils/eventsLoggerHelper';
 *
 * await eventsLoggerHelper('User logged in', 'authLog.txt');
 *
 * await eventsLoggerHelper(
 *   { user: 'john_doe', action: 'login', success: true },
 *   'authLog.txt'
 * );
 * ```
 */

import { promises as fsPromise } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { format } from 'date-fns';
import { v4 as uuid } from 'uuid';
import { getEnvMode, devKey } from '@/utils/helpers/common.helper';

// Resolve __dirname in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Logs are always written to /src/logs
export const logDir = path.resolve(__dirname, '../../logs');

// Accepted message types
export type LogMessage = string | Record<string, unknown>;

/**
 * Logs an event to a file with UUID and timestamp.
 * Format includes visual separator for clarity.
 *
 * @param message - A string message or an object representing the log entry.
 * @param logFileName - Name of the file to write to (e.g. "authLog.txt").
 */
export const eventsLoggerHelper = async (
  message: LogMessage,
  logFileName: string
): Promise<void> => {
  const dateTime = format(new Date(), 'dd-MM-yyyy HH:mm:ss');
  const requestId = uuid();

  let formattedMessage = '';

  if (typeof message === 'string') {
    formattedMessage = `Message: ${message}`;
  } else if (typeof message === 'object' && message !== null) {
    const keyValueLines = Object.entries(message)
      .map(([key, val]) => {
        let valueToLog: string;
        try {
          valueToLog = typeof val === 'object' ? JSON.stringify(val, null, 2) : String(val);
        } catch {
          valueToLog = '[Unserializable]';
        }
        return `${key}: ${valueToLog}`;
      })
      .join('\n');
    formattedMessage = keyValueLines;
  } else {
    formattedMessage = 'Message: [Invalid log content]';
  }

  const fullLog = [
    '========================================',
    `📅 Request Date: ${dateTime}`,
    `🆔 Request ID: ${requestId}`,
    formattedMessage,
    '========================================\n',
  ].join('\n');

  if (devKey && getEnvMode(devKey)) {
    console.log('[LOG OUTPUT]\n' + fullLog);
  }

  const logFilePath = path.join(logDir, logFileName);

  try {
    await fsPromise.access(logDir);
  } catch {
    await fsPromise.mkdir(logDir, { recursive: true });
  }

  await fsPromise.appendFile(logFilePath, fullLog);
};
