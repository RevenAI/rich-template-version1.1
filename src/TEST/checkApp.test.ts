/* import { Request, Response } from 'express';
import { AppError } from '@/utils/tools/appError';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import { userRoles } from '@/lib/userRoles';
import { getUserModels } from '@/models/users/getUserModels';

interface BusinessContext {
  id: string;
  health: {
    dbName: string;
    readyState: number;
  };
}

interface BusinessRequest extends Request {
  businessContext?: BusinessContext;
  businessDb?: any;
  ip: string;
  hostname: string;
}

interface TestResponseData {
  message: string;
  tenant?: string;
  db?: string;
  state?: number;
  ip?: string;
  hostname?: string;
}

// Safe stringify function that handles circular references
const safeStringify = (obj: any, indent = 2): string => {
  const cache = new Set();
  return JSON.stringify(obj, (key, value) => {
    if (typeof value === 'object' && value !== null) {
      if (cache.has(value)) {
        // Circular reference found
        return '[Circular]';
      }
      cache.add(value);
    }
    return value;
  }, indent);
};

export const testMiddleware = async (req: BusinessRequest, res: Response<TestResponseData>) => {
  if (!req.businessContext) {
    simpleLogger.error('Middleware test failed - businessContext not found');
    return res.status(500).json({ message: '❌ Middleware did not run' });
  }

  try {
    const rolesArray = Object.values(userRoles);
    
    // Safe logging of complex objects
    simpleLogger.debug('[Middleware Test] Initial Data', {
      rolesArray,
      db: req.businessDb ? {
        name: req.businessDb.name,
        host: req.businessDb.host,
        port: req.businessDb.port,
        // Add other non-circular properties you need
      } : null,
      context: req.businessContext
    });

    // Test model retrieval - don't log full models
    const { models } = await getUserModels(req, rolesArray);
    simpleLogger.debug('[Middleware Test] Retrieved Models', {
      modelCount: Object.keys(models).length,
      modelNames: Object.keys(models)
    });

    // Success response
    return res.status(200).json({
      message: '✅ Middleware ran successfully',
      tenant: req.businessContext.id,
      db: req.businessContext.health.dbName,
      state: req.businessContext.health.readyState,
      ip: req.ip,
      hostname: req.hostname
    });

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error during model retrieval';
    simpleLogger.error('[Middleware Test] Error', { 
      error: errorMessage,
      stack: error instanceof Error ? error.stack : undefined
    });
    
    // Return error response instead of throwing if this is an HTTP endpoint
    return res.status(500).json({ 
      message: `Test failed: ${errorMessage}` 
    });
  }
};
 */