import express, { Express, Router, Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import compression from 'compression';
import securityMiddleware from '@/utils/tools/security';
import corsConfig from '@/config/cors/corsConfig';
import { connectDefaultDatabase } from '@/config/db/connectDefaultDatabase';
import { reqLogger } from '@/middlewares/loggers/requestLogger';
import { errLogger } from '@/middlewares/loggers/errorLogger';
import { connectBusinessToDatabase } from '@/middlewares/global/connectBusinessToDatabase';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';
import { isTestMode } from '@/config/appConfig';
import { simpleLogger } from '@/utils/helpers/simpleLogger';
import mongoose from 'mongoose';
import fetchBusinessRouter from '@/routes/business/FetchBusiness.route';
import updateBusinessRouter from '@/routes/business/ModifyBusiness.route';
import registerBusinessRouter from '@/routes/business/RegisterBusiness.route';
import permissionsRouter from '@/routes/business/Permission.route';
import emailRouter from '@/routes/services/email/Welcome.route';
import { __debug, lg } from '@/config/others/debuggingConfig';
import resetRateLimitRouter from '@/routes/services/rate-limit/rate-limit';
import filesRouter from '@/routes/services/files/files.route';
import roleRouter from '@/routes/RBAC/Role.Route';
import userPermissionRouter from '@/routes/RBAC/Permission.Route';
import registerRouter from '@/routes/authentication/Register.route';
import authRouter from '@/routes/authentication/Authentication.route';
import modifyBusinessRouter from '@/routes/business/ModifyBusiness.route';
import applicationSettingsRouter from '@/routes/SYSTEM/AppSettings.route';
import systemSettingsRouter from '@/routes/SYSTEM/SystemSettings.route';
import debuggingRouter from '@/routes/SYSTEM/Debugging.route';
import { initializeRedisWithRateLimiter } from '@/config/memory/memoryInitializer';
import adminAuthRouter from '@/routes/authentication/AdminAuth.route';
import modificationsRouter from '@/routes/authentication/Modifications.route';
import fetchingRouter from '@/routes/authentication/Fetching.routes';
import whatsAppRouter from '@/routes/whatsapp/WhatsApp.route';
import webhookRouter from '@/routes/webhook/Webhook.route';
import whatsAppTestingRouter from '@/routes/whatsapp/WhatsAppTest.route';

// =====================
// CONSTANTS
// =====================
//the main based prefix indicating the first version of the app
const BASE_PREFIX = '/api/v1/';

//other prefixes
const BUSINESS_PREFIX = 'business'; //output with the base = /api/v1/business
const EMAIL_PREFIX = 'emails'; //output with the base = /api/v1/emails
const RATE_LIMIT_PREFIX = 'rate-limit-services';
const FILES_PREFIX = 'files';
const ROLES_PREFIX = 'roles';
const USER_PERMISSION_PREFIX = 'user-permissions';
const AUTH_PREFIX = 'auth';
const ADMIN_AUTH_PREFIX = 'auth/admins';
const APP_SETTINGS_PREFIX = 'app-settings'; //admin access for app default config
const SYSTEM_SETTINGS_PREFIX = 'system-settings';  //can be access by business owner. multi-tenant aware
const DEBUGGING_PREFIX = 'debugs';
const WHATSAPP_PREFIX = 'whatsapp';
const WHATSAPP_TEST_PREFIX = 'whatsapp/test';
const WEBHOOK_WHATSAPP_PREFIX = 'webhook';

// Type for application routes
type AppRoute = {
  path: string;
  router: Router;
};

const app: Express = express();

// =====================
// SECURITY FIRST
// =====================
app.use(securityMiddleware);
app.use(corsConfig);
app.use(compression());

// =====================
// REQUEST LOGGING
// =====================
if (!isTestMode) {
  app.use(morgan('dev'));
}
app.use(reqLogger);

// =====================
// BODY PARSING
// =====================
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(cookieParser());

// =====================
// DATABASE CONNECTION
// =====================
// Configure Redis and rate limits after connection is established
await initializeRedisWithRateLimiter()
  .then(() => console.log('Redis and rate limiting initialized'))
    .catch(err => console.error('Initialization failed:', err));
    
// =====================
// DATABASE CONNECTION
// =====================
// Default db connection - not multi-tenant aware
// This must be connected before the multi-tenant db connections
connectDefaultDatabase()
  .then(() => {
    console.log('✅ Connected to the default database');
  })
  .catch((err: unknown) => {
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    logEnvBasedMsg(
      `❌ Failed to connect to the default database: ${errorMessage}`,
      '❌ Failed to connect to the default database'
    );
    process.exit(1);
  });

// =====================
// DEFAULT ROUTES
// =====================
//routes that should bypass multi-tenant connections
// =====================
// ROOT ROUTE (Avoid 404 for '/')
// =====================
app.get('/', (_req: Request, res: Response) => {
  res.send('🟢 PiCliq Backend is running');
});

// =====================
// HEALTH CHECK
// =====================
//app.get('/health', (_req: Request, res: Response) => { 
//  res.status(200).json({ status: 'OK' });
//});

const defaultAppRoutes: AppRoute[] = [
  { path: `${BASE_PREFIX}${APP_SETTINGS_PREFIX}`, router: applicationSettingsRouter },
  { path: `${BASE_PREFIX}${ADMIN_AUTH_PREFIX}`, router: adminAuthRouter },
  
  { path: `${BASE_PREFIX}${BUSINESS_PREFIX}`, router: permissionsRouter },
  { path: `${BASE_PREFIX}${BUSINESS_PREFIX}`, router: registerBusinessRouter },
  { path: `${BASE_PREFIX}${BUSINESS_PREFIX}`, router: updateBusinessRouter },
  { path: `${BASE_PREFIX}${BUSINESS_PREFIX}`, router: fetchBusinessRouter },
  { path: `${BASE_PREFIX}${BUSINESS_PREFIX}`, router: modifyBusinessRouter },
 
  //email routes
  { path: `${BASE_PREFIX}${EMAIL_PREFIX}`, router: emailRouter },
  { path: `${BASE_PREFIX}${RATE_LIMIT_PREFIX}`, router: resetRateLimitRouter },

  // { path: `${BASE_PREFIX}${WEBHOOK_WHATSAPP_PREFIX}`, router: webhookRouter }, //whatsapp webhook global
 
  // Add other routes here

 
];

defaultAppRoutes.forEach(({ path, router }) => {
  app.use(path, router);
});


// Webhook routes are mounted separately.
// The router itself decides which endpoints are global (no tenant DB) 
// and which require a tenant connection.
app.use(`${BASE_PREFIX}${WEBHOOK_WHATSAPP_PREFIX}`, webhookRouter);

// Business/multi-tenants connection
app.use(connectBusinessToDatabase as express.RequestHandler);

  
//===================================================================================================
// TESTING ROUTES
//===================================================================================================
  // Register the route in your Express app
//app.get('/test-middleware', testMiddleware);

// =============================
// MULTI-TENANTS AWARE ROUTES
// =============================
const multiTenantAwareRoutes: AppRoute[] = [
  //multi-tenant aware settings route
  { path: `${BASE_PREFIX}${SYSTEM_SETTINGS_PREFIX}`, router: systemSettingsRouter },
  
   //files routes
   { path: `${BASE_PREFIX}${AUTH_PREFIX}`, router: registerRouter },
   { path: `${BASE_PREFIX}${FILES_PREFIX}`, router: filesRouter },
   { path: `${BASE_PREFIX}${ROLES_PREFIX}`, router: roleRouter },
   { path: `${BASE_PREFIX}${USER_PERMISSION_PREFIX}`, router: userPermissionRouter },
   { path: `${BASE_PREFIX}${AUTH_PREFIX}`, router: authRouter }, //uses '/auth' endpoint
   { path: `${BASE_PREFIX}${AUTH_PREFIX}`, router: modificationsRouter }, //uses '/auth' endpoint
   { path: `${BASE_PREFIX}${AUTH_PREFIX}`, router: fetchingRouter }, //uses '/auth' endpoint
   { path: `${BASE_PREFIX}${WHATSAPP_PREFIX}`, router: whatsAppRouter }, 
   { path: `${BASE_PREFIX}${WHATSAPP_TEST_PREFIX}`, router: whatsAppTestingRouter }, 

  // Add other routes here

   //debugging in multi-tenant aware routes
   { path: `${BASE_PREFIX}${DEBUGGING_PREFIX}`, router: debuggingRouter },
];

multiTenantAwareRoutes.forEach(({ path, router }) => {
  app.use(path, router);
});

//watching db connections
setInterval(() => {
  const connections = mongoose.connections;
  simpleLogger.debug('[DB Connection States]', {
    count: connections.length,
    connections: connections.map(c => ({
      db: c.db?.databaseName,
      readyState: c.readyState,
      host: c.host
    }))
  });
}, 30000);

// =====================
// ERROR HANDLING
// =====================
app.use(errLogger as express.ErrorRequestHandler);

export default app;