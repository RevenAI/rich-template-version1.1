import { Request, Response, NextFunction } from 'express';
import { UAParser } from 'ua-parser-js';
import { eventsLoggerHelper } from '@/utils/helpers/eventsLogger.helper';
import axios from 'axios';

/**
 * @function reqLogger
 * @description
 * Express middleware that logs HTTP request details:
 * - Method, Origin, URL, User-Agent, IP, Geolocation (via ip-api.com)
 * - Saves logs to file and prints to console in dev mode
 *
 * @param req Express Request
 * @param res Express Response
 * @param next Express NextFunction
 * @returns void
 *
 * @example
 * import { reqLogger } from '@/middlewares/reqLogger';
 * app.use(reqLogger);
 */
export const reqLogger = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const origin = req.headers.origin || 'Unknown origin';
  const userAgentString = req.headers['user-agent'] || 'Unknown UA';
  const parser = new UAParser(userAgentString);
  const userAgentData = parser.getResult();

  const userIP = req.headers['x-forwarded-for']?.toString().split(',')[0] || req.socket.remoteAddress || 'Unknown IP';

  let location = 'Location information unavailable';
  try {
    const geo = await axios.get(`http://ip-api.com/json/${userIP}`);
    const { city, regionName, country } = geo.data;
    if (city && regionName && country) {
      location = `${city}, ${regionName}, ${country}`;
    }
  } catch (err: any) {
    if (process.env.NODE_ENV === 'development') {
      console.error('❌ Error fetching IP location:', err.message);
    }
  }

  const logMessage = `
==================== REQUEST LOG ====================
🧭 Method: ${req.method}
🌍 Origin: ${origin}
🔗 URL: ${req.originalUrl}
🧠 User-Agent: ${JSON.stringify(userAgentData, null, 2)}
📍 Location: ${location}
🌐 IP Address: ${userIP}
=====================================================
`;

  eventsLoggerHelper(logMessage, 'reqLog.txt');

  if (process.env.NODE_ENV === 'development') {
    console.log(`[REQUEST] ${req.method} ${req.path}`);
  }

  next();
};
