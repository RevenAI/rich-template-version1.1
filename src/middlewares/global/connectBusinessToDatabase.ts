import { dbManager } from '@/config/db/dbConnectManager';
import config, { isDevMode } from '@/config/appConfig';
import { performance } from 'perf_hooks';
import { Request, Response, NextFunction } from 'express';
import businessTracker from '@/utils/tools/businessTracker';
import { formatString } from '@/utils/helpers/validations.helper';
import mongoose from 'mongoose';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { rateLimitService } from '@/services/rate-limit/rateLimit.service';
import { RATE_LIMIT_HEADERS, RATE_LIMIT_NAMES } from '@/config/rate-limit/rateLimit.constants';
import { AppError } from '@/utils/tools/appError';
import { __debug } from '@/config/others/debuggingConfig';
import { getSystemModels } from '@/models/SYSTEM-DB/helpers/getSystemModels';
import { ModelNames } from '@/models/dbModels';

// Types
interface BusinessIdentification {
  value: string | null;
  source: 'subdomain' | 'header' | 'query' | 'default' | 'whatsapp_webhook' | 'unknown';
}

interface BusinessContext {
  id: string;
  source: string;
  connectionTime: number;
  health: {
    readyState: number;
    dbName: string;
    timestamp: Date;
  };
  security: {
    validated: boolean;
    isolationVerified: boolean;
  };
  initialized?: boolean;
}

// Constants
const DEFAULT_BUSINESS_ID = formatString(config.business.defaultBusiness || 'picliq', 3);
const MAX_IDENTIFICATION_ATTEMPTS = 3;

// Main middleware with enhanced security
export const connectBusinessToDatabase = async (
  req: Request & { 
    businessDb?: mongoose.Connection;
    businessContext?: BusinessContext;
    idMethod?: string;
  }, 
  res: Response, 
  next: NextFunction
) => {
  const startTime = performance.now();
  let businessId: BusinessIdentification = { value: null, source: 'unknown' };

  try { 
    // Apply new rate limiting service
    try {
      await rateLimitService.consume(req, RATE_LIMIT_NAMES.BUSINESS);
    } catch (rateLimitError) {
      if (rateLimitError instanceof AppError && rateLimitError.statusCode === 429) {
        res.set({
          [RATE_LIMIT_HEADERS.RETRY_AFTER]: rateLimitError.retryAfter?.toString() || '60',
          [RATE_LIMIT_HEADERS.LIMIT]: rateLimitError.limit?.toString() || '100',
          [RATE_LIMIT_HEADERS.REMAINING]: '0',
          [RATE_LIMIT_HEADERS.RESET]: rateLimitError.reset?.toString() || Math.floor(Date.now() / 1000 + 60).toString()
        });
      }
      throw rateLimitError;
    }

    // Business identification with attempt limiting
    let attempts = 0;
    let identificationResult: BusinessIdentification = { value: null, source: 'unknown' };
    
    while (attempts < MAX_IDENTIFICATION_ATTEMPTS && !identificationResult.value) {
      identificationResult = await identifyBusiness(req, attempts > 0);
      attempts++;
    }
    
    businessId = identificationResult;
    req.idMethod = businessId.source;

    // Validate business ID
    if (!businessId.value) {
      await dbManager.logConnectionEvent(null, 'VALIDATION', 'Business identification failed', 'ERROR', {
        attempts,
        headers: Object.keys(req.headers),
        hostname: req.hostname
      });
      return res.status(400).json({ 
        error: 'Unable to identify business',
        support: config.system_services.support_email
      });
    }

    // Normalize and validate business ID format
    businessId.value = formatString(businessId.value, 3);
    if (!config.business.regex.test(businessId.value)) {
      await dbManager.logConnectionEvent(businessId.value, 'VALIDATION', 'Invalid business identifier format', 'ERROR');
      return res.status(400).json({
        error: 'Invalid business identifier format',
        pattern: config.business.regex.toString()
      });
    }

    // Track business access
    if (config.tracking.enabled) {
      try {
        await businessTracker.trackBusinessUsage(businessId.value);
      } catch (trackingError) {
        await dbManager.logConnectionEvent(businessId.value, 'TRACKING', 'Usage tracking failed', 'WARN');
      }
    }

    // Establish and validate business connection
    const businessConnection = await dbManager.getBusinessDbConnection(businessId.value);
    if (!await dbManager.validateBusinessConnection(businessConnection, businessId.value)) {
      throw AppError.ServiceUnavailable('Invalid database connection. Try later.');
    }

    // Add explicit connection verification
    if (!businessConnection || businessConnection.readyState !== 1) {
      const errorMsg = `Connection failed (state: ${businessConnection?.readyState})`;
      simpleLogger.debug('[Tenant Connection]', {
        tenant: businessId.value,
        connectionState: businessConnection?.readyState,
        error: errorMsg
      });
      throw AppError.UnprocessableEntity(`Tenant DB connection failed: ${errorMsg}`);
    }

    // Verify we can actually ping the database
    try {
      if (businessConnection.db) {
        await businessConnection.db.admin().ping();
        simpleLogger.debug('[Tenant Connection]', {
          message: 'Successfully connected and pinged tenant database',
          dbName: businessConnection.db.databaseName
        });
      }
    } catch (pingErr: any) {
      throw AppError.UnprocessableEntity(`Tenant DB ping failed: ${pingErr.message}`);
    }

    const connectionTime = performance.now();

    // Attach to request with security context
    req.businessDb = businessConnection;
    req.businessContext = {
      id: businessId.value,
      source: businessId.source,
      connectionTime: connectionTime - startTime,
      health: {
        readyState: businessConnection.readyState,
        dbName: businessConnection.db?.databaseName || 'unknown',
        timestamp: new Date()
      },
      security: {
        validated: true,
        isolationVerified: true
      },
      initialized: true
    };

    // Add cleanup handler
    res.on('finish', () => {
      const totalTime = performance.now() - startTime;
      dbManager.logConnectionEvent(businessId.value, 'REQUEST', 'Request completed', 'INFO', {
        duration: totalTime,
        statusCode: res.statusCode
      }).catch(() => {}); // Prevent unhandled promise rejection
    });

    return next();
  } catch (err) {
    await handleError(err as Error, res, startTime, businessId.value ?? null);
  }
};

// Enhanced business identification
async function identifyBusiness(req: Request, isRetry = false): Promise<BusinessIdentification> {
  let enforceDev = false;
  const headerKey = formatString(config.business.slugKey, 3);
  if (!headerKey) {
    throw AppError.NotFound('Slug key is required but missing');
  }
  
  // 1. Header identification (primary)
  const headerValue = req.headers[headerKey] as string;
  if (headerValue) {
    const normalized = formatString(headerValue, 3);
    if (config.business.regex.test(normalized)) {
      const { Business } = getSystemModels([ModelNames.BUSINESS]);
      if (!Business) {
        throw AppError.NotFound('System model not found for Business validation');
      }

      // Ensure slug exists in system before accepting it
      const business = await Business.findOne({ slug: normalized }).lean();
      if (!business) {
        throw AppError.NotFound(
          `Business not found for slug: ${normalized}`
        );
      }

      return { value: normalized, source: 'header' };
    }
  }

     // 2. Webhook payload (WhatsApp phone_number_id)
  const phoneNumberId = req.body?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
  if (phoneNumberId) {
    const { Business } = getSystemModels([ModelNames.BUSINESS]);
    if (!Business) {
      throw AppError.NotFound(
        'Model not found to initiate slug for WhatsApp business webhook'
      );
    }

    //find by phone
    //meta whatsapp phone_number_id and phone in Business collection
    //are configured to be the same
    const business = await Business.findOne({ phone: phoneNumberId }).lean();
    if (!business) {
      throw AppError.NotFound(
        `Business not found for WhatsApp webhook mapping (phone_number_id: ${phoneNumberId})`
      );
    }

    return {
      value: formatString(business.slug, 3),
      source: 'whatsapp_webhook'
    };
  }


    if (!headerValue) {
      throw AppError.NotFound('Slug value not found');
    } else {
      console.log('Header key for tenant database connection is provided and confirmed') //this is logs even in production mode. __debug only logs in dev mode
    }

   // 2. Subdomain identification (secondary)
   //   if (!isRetry && hostParts.length > 2) {
   //     const subdomain = formatString(hostParts[0], 3);
   //     if (config.business.regex.test(subdomain)) {
   //       enforceDev = false;
   //       return { value: subdomain, source: 'subdomain' };
   //     }
   //   }
  
  // 3. Development fallback
  if (isDevMode && enforceDev) {
    return { value: DEFAULT_BUSINESS_ID, source: 'default' };
  }
  
  return { value: null, source: 'unknown' };
}

// Enhanced error handling with proper typing
async function handleError(
  err: Error & { statusCode?: number; expose?: boolean; code?: string },
  res: Response,
  startTime: number,
  businessId: string | null 
): Promise<void> {
  const endTime = performance.now();
  const duration = endTime - startTime;
  
  await dbManager.logConnectionEvent(businessId, 'ERROR', err.message, 'ERROR', {
    duration,
    stack: isDevMode ? err.stack : undefined,
    code: err.code
  }).catch(() => {}); // Prevent logging errors from crashing the app

  if (!res.headersSent) {
    const status = determineErrorStatus(err);
    const response = {
      error: getClientErrorMessage(err),
      reference: `ERR-${Date.now()}`,
      ...(status >= 500 && { support: process.env.SUPPORT_CONTACT })
    };
    
    res.status(status).json(response);
  }
}

function determineErrorStatus(err: Error & { statusCode?: number }): number {
  if (err.statusCode) return err.statusCode;
  if (err.message.includes('temporarily unavailable')) return 503;
  if (err.message.includes('validation')) return 400;
  return 500;
}

function getClientErrorMessage(err: Error & { expose?: boolean }): string {
  if (config.authCASL) return err.message;
  return err.expose ? err.message : 'An unexpected error occurred';
}
  


export default connectBusinessToDatabase;