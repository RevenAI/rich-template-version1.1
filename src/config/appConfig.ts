import { safeParseInt } from "@/utils/tools/parse.helper";
import AppConfig, { EnvironmentMode } from "@/types/config/AppConfig";
import { toMilliseconds, toSeconds, validateBoolean, validateConfig } from "@/config/validateConfig";
import { TypeAppSettingsNames } from "@/lib/common.lib";

const config: AppConfig = {
  // Server Settings
  server: {
    port: process.env.PORT || 3501,
    host: process.env.HOST || 'localhost', //'127.0.0.1', 
    env: process.env.NODE_ENV || 'development',
    modeKey: {
      dev: process.env.DEV_MODE_KEY ?? '',
      prod:  process.env.PROD_MODE_KEY ?? '',
      test:  process.env.TEST_MODE_KEY ?? ''
    },
    ipInfoToken: process.env.APP_IPinfo_TOKEN ?? '', //"node-ipinfo": "^4.0.1" not currently in used and may eb removed
    shutdownTimeout: safeParseInt(process.env.SHUTDOWN_TIMEOUT, 5000),
    
  },

  client: {
    frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost'
  },

  // Database Connection Settings
  connection: {
    maxPoolSize: safeParseInt(process.env.DB_MAX_POOL_SIZE, 10),
    minPoolSize: safeParseInt(process.env.DB_MIN_POOL_SIZE, 1),
    connectTimeoutMS: safeParseInt(process.env.DB_CONNECT_TIMEOUT, 5000),
    serverSelectionTimeoutMS: safeParseInt(process.env.DB_SERVER_TIMEOUT, 5000),
    socketTimeoutMS: safeParseInt(process.env.DB_SOCKET_TIMEOUT, 30000),
    maxIdleTimeMS: safeParseInt(process.env.DB_MAX_IDLE_TIME, 30000),
    retryAttempts: safeParseInt(process.env.DB_RETRY_ATTEMPTS, 3),
    initialRetryDelay: safeParseInt(process.env.DB_INITIAL_RETRY_DELAY, 1000),
    maxRetryDelay: safeParseInt(process.env.DB_MAX_RETRY_DELAY, 8000),
    heartbeatFrequencyMS: safeParseInt(process.env.DB_HEARTBEAT_FREQ, 10000),
    appName: process.env.APP_NAME || "PiCliq",
    logoUrl: process.env.LOGO_URL || '',

    
    maxUses: safeParseInt(process.env.MAX_USE, 100),
    maxLifetime: safeParseInt(process.env.MAX_LIFE_TIME, 3600000), //1 hour
    cleanUpInterval: safeParseInt(process.env.CONNECTION_CLEANUP_INTERVAL, 300000), //5 minutes

    // critical for system db connection
    systemDbURI: process.env.SYSTEM_DB_URI || null,
    systemDbURIDriverConfig: process.env.SYSTEM_DB_URI_DRIVER_CONFIG || null,
    systemDbName: process.env.SYSTEM_DB_NAME || null,

    devSystemDbURI: process.env.DEV_SYSTEM_DB_URI || null,
    devSystemDbURIDriverConfig: process.env.DEV_SYSTEM_DB_URI_DRIVER_CONFIG || null,
    devSystemDbName: process.env.DEV_SYSTEM_DB_NAME || null,

    //model related config
    modelCacheTTL: safeParseInt(process.env.MODEL_CACHE_TTL, 86400),
    dbConnRetryDelay: safeParseInt(process.env.DB_CONNECTION_RETRY_DELAY, 100),
    modelMaxCacheSizeInMemory: safeParseInt(process.env.MAX_CACHE_SIZE, 1000),
    
  },

  // Business Identification Settings
  business: {
    headerKey: process.env.BUSINESS_HEADER_KEY || 'x-picliq-id',
    slugKey: process.env.BUSINESS_SLUG_KEY || 'x-slug-key',
    queryParam: process.env.BUSINESS_QUERY_PARAM || 'picliq',
    cookieName: process.env.BUSINESS_COOKIE_NAME || 'picliq_id',
    subdomainIndex: safeParseInt(process.env.BUSINESS_SUBDOMAIN_INDEX, 0),
    regex: process.env.BUSINESS_VERIFICATION_REGEX
      ? new RegExp(process.env.BUSINESS_VERIFICATION_REGEX)
      : /^[a-zA-Z0-9-]{1,32}$/,
    defaultBusiness: process.env.DEFAULT_BUSINESS || 'picliq',
    maxIdentifierLength: safeParseInt(process.env.BUSINESS_MAX_ID_LENGTH, 32),
  },

  email: {
    templateDir: process.env.EMAIL_TEMPLATE_DIR || 'src/services/email/templates',
    templateExt: process.env.EMAIL_TEMPLATE_EXT || '.pug',
    resendApiKey: process.env.RESEND_API_KEY || '',
    defaultFrom: process.env.EMAIL_FROM || 'no-reply@example.com',
    defaultFromName: process.env.EMAIL_FROM_NAME || 'PiCliq',
    templateCache: validateBoolean(process.env.RATE_LIMIT_SKIP_SUCCESS || 'true') ?? true,
    resendRegisteredEmail: process.env.RESEND_REGISTERED_EMAIL
  },
  
  user: {
    userRoleKey: process.env.USER_ROLE_KEY || 'x-user-role',
  },

  uploads: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    secure: validateBoolean(process.env.SECURE || 'true') ?? true,

    // File Upload Configuration
    maxFileSizeMB: safeParseInt(process.env.MAX_FILE_SIZE_MB, 100),
    maxFilesPerUser: safeParseInt(process.env.MAX_FILES_PER_USER, 100),
    maxStorageMBPerUser: safeParseInt(process.env.MAX_STORAGE_MB_PER_USER, 1024),
    allowedMimeTypes: (process.env.ALLOWED_MIME_TYPES || 'image/jpeg,image/png,image/gif,application/pdf').split(','),

    // Virus Scanning Configuration
    antivirusEnabled: validateBoolean(process.env.ANTIVIRUS_ENABLED || 'true') ?? true,
    antivirusCommand: process.env.ANTIVIRUS_COMMAND || 'clamscan --no-summary',
    clamAVHost: process.env.CLAMAV_HOST || 'localhost',
    clamAVPort: safeParseInt(process.env.CLAMAV_PORT, 3310),

    // Rate Limiting
    fileUploadRateLimit: safeParseInt(process.env.FILE_UPLOAD_RATE_LIMIT, 10),
    fileDownloadRateLimit: safeParseInt(process.env.FILE_DOWNLOAD_RATE_LIMIT, 30),

    // Temporary Storage
    tempUploadDir: process.env.TEMP_UPLOAD_DIR || './tmp/uploads',
  },

  registration: {
    regPermitKey: process.env.REG_PERMIT_KEY || 'x-reg-permit',
    emailPermKey: process.env.EMAIL_PERM_KEY || 'testing23@example.com'
  },

  // Security
  rateLimit: {
    windowMs: safeParseInt(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    max: safeParseInt(process.env.RATE_LIMIT_MAX, 100),
    message: 'Too many requests, please try again later',
    trustProxy: validateBoolean(process.env.TRUST_PROXY || 'true') ?? true,
    skipSuccessfulRequests: validateBoolean(process.env.RATE_LIMIT_SKIP_SUCCESS || 'true') ?? true,
  },

//  jwtToken: {
//    accessSecret: process.env.ACCESS_TOKEN_SECRET,
//    refreshSecret: process.env.REFRESH_TOKEN_SECRET,
//    refreshEndpoint: process.env.REFRESH_TOKEN_PATH_VALUE,
//    accessExpiresIn: {
//      dev: safeParseInt(process.env.JWT_DEV_ACCESS_TOKEN_EXPIRES_IN, 900),
//      prod: safeParseInt(process.env.JWT_PROD_ACCESS_TOKEN_EXPIRES_IN, 600),
//      longer: safeParseInt(process.env.JWT_PROD_ACCESS_TOKEN_EXPIRES_IN_FOR_REMEMBER_ME, 430000),
//    },
//    refreshExpiresIn: {
//      dev: safeParseInt(process.env.JWT_DEV_REFRESH_TOKEN_EXPIRES_IN, 900),
//      prod: safeParseInt(process.env.JWT_PROD_REFRESH_TOKEN_EXPIRES_IN, 600),
//      longer: safeParseInt(process.env.JWT_PROD_REFRESH_TOKEN_EXPIRES_IN_FOR_REMEMBER_ME, 430000),
//    },
//  },

jwtToken: {
  accessSecret: process.env.ACCESS_TOKEN_SECRET,
  refreshSecret: process.env.REFRESH_TOKEN_SECRET,
  refreshEndpoint: process.env.REFRESH_TOKEN_PATH_VALUE,

  // Store all as SECONDS for Redis
  refreshExpiresIn: {
    dev: toSeconds(process.env.JWT_DEV_REFRESH_TOKEN_EXPIRES_IN, 900),
    prod: toSeconds(process.env.JWT_PROD_REFRESH_TOKEN_EXPIRES_IN, 600),
    longer: toSeconds(process.env.JWT_PROD_REFRESH_TOKEN_EXPIRES_IN_FOR_REMEMBER_ME, 430000),
  },

  accessExpiresIn: {
    dev: toMilliseconds(toSeconds(process.env.JWT_DEV_ACCESS_TOKEN_EXPIRES_IN, 900)),
    prod: toMilliseconds(toSeconds(process.env.JWT_PROD_ACCESS_TOKEN_EXPIRES_IN, 600)),
    longer: toMilliseconds(toSeconds(process.env.JWT_PROD_ACCESS_TOKEN_EXPIRES_IN_FOR_REMEMBER_ME, 430000)),
  }
},

  businessVerification: {
    enable: validateBoolean(process.env.REQUIRE_BUSINESS_VERIFICATION || 'true') ?? true,
  },

  circuitBreaker: {
    failureThreshold: safeParseInt(process.env.CIRCUIT_BREAKER_THRESHOLD, 3),
    resetTimeout: safeParseInt(process.env.CIRCUIT_BREAKER_RESET, 300000),
    halfOpenThreshold: safeParseInt(process.env.CIRCUIT_BREAKER_HALF_OPEN, 1),
    timeout: safeParseInt(process.env.CIRCUIT_BREAKER_TIMEOUT, 10000),
  },

  healthCheck: {
    interval: safeParseInt(process.env.HEALTH_CHECK_INTERVAL, 60000),
    timeout: safeParseInt(process.env.HEALTH_CHECK_TIMEOUT, 5000),
    healthCheckPath: process.env.HEALTH_CHECK_PATH || '/health',
    statusCheckPath: process.env.HEALTH_STATUS_PATH || '/status',
    threshold: safeParseInt(process.env.HEALTH_CHECK_THRESHOLD, 3),
  },

  logging: {
    level: process.env.LOG_LEVEL || 'info',
    dbFile: process.env.DB_LOG_FILE || 'db_connections.log',
    accessFile: process.env.ACCESS_LOG_FILE || 'access.log',
    errorFile: process.env.ERROR_LOG_FILE || 'errors.log',
    auditFile: process.env.AUDIT_LOG_FILE || 'audit.log',

    retryLogPath: 'logs/retry-service.log',
    //more (to be replaced with env varibales in future)
  controllerErrors: {
    commonError: 'common_ctrl_errors.log',
    catchBlockError: 'catched_ctrl_errors.log',
    roleCreationErrors: 'roleCreationErrors.log',
    cacheErrors: 'cacheErrors.log',
    deletionErrors: 'deletionErrors.log',
    caslCacheLog: 'casl-cache.log',
    caslLog: 'authLog.log'
  },
  
  controllerSuccess: {
    deletionSuccess: 'deletionSuccess.log',
  },
  },

  tracking: {
    enabled: validateBoolean(process.env.BUSINESS_TRACKING_ENABLED || 'true') ?? true,
    interval: safeParseInt(process.env.BUSINESS_TRACKING_INTERVAL, 300000),
    maxConnections: safeParseInt(process.env.BUSINESS_TRACKING_MAX_CONNECTIONS, 1000),
    maxRecentBusinesses: safeParseInt(process.env.MAX_RECENT_BUSINESSES, 10),
  },

  retryService: {
    maxAttempts: safeParseInt(process.env.RETRY_MAX_ATTEMPTS, 3),
    baseDelayMs: safeParseInt(process.env.RETRY_BASE_DELAY_MS, 100),
    maxDelayMs: safeParseInt(process.env.RETRY_MAX_DELAY_MS, 30000),
    jitterFactor: parseFloat(process.env.RETRY_JITTER_FACTOR ||  '0.2'),
    timeoutMs: safeParseInt(process.env.RETRY_TIMEOUT_MS, 5000),
  },

  //report-to API
  csp: {
    // For CSP violation reports (legacy browsers)
    cspReportUri: process.env.CSP_REPORT_URI || 'https://picliq.report-uri.com/r/d/csp/enforce',

    // For newer browsers using Report-To API
    cspReportGroup: process.env.CSP_REPORT_GROUP || 'csp-endpoint',
    
    // Enable/disable CSP reporting
    enabled: process.env.NODE_ENV === 'production'
  },

  //redis config
  redis: {
    enabled: validateBoolean(process.env.ENABLE_REDIS || 'true') ?? true,
    host: process.env.REDIS_HOST,
    port: process.env.REDIS_PORT,
    password: process.env.REDIS_PASSWORD,

    // app setting
    appSettingsCacheTTL: safeParseInt(process.env.APP_SETTING_CACHE_TTL, 3600),
  },

  //system and app settings and services
  system_services: {
    support_email: process.env.SUPPORT_EMAIL,

    defaultUserData: {
      firstName: process.env.FIRST_NAME ?? 'Ibrahim',
      surname: process.env.SURNAME ?? 'Tijani',
      gender: process.env.GENDER ?? 'male',
      email: process.env.EMAIL ?? 'ibrahim01@gmail.com',
      phoneNumber: process.env.PHONE ?? '08160328233',
      password: process.env.USER_PASSWORD ?? 'password@12345',
      bio: process.env.USER_BIO ?? 'I am an AI software engineer',
    }
  },

  authCASL: {
    longTimeout: safeParseInt(process.env.LONG_PERM_REDIS_CACHE_TIMEOUT, 3600),
    shortTimeout: safeParseInt(process.env.SHORT_PERM_REDIS_CACHE_TIMEOUT, 300),
    schemaCacheTTL: safeParseInt(process.env.SCHEMA_REDIS_CACHE_TTL, 3600),
    maxConditionComplexity: safeParseInt(process.env.MAX_CONDITION_COMPLEXITY, 10),
  },

  //Core app settings
  settings: {
    appSettingsName: process.env.APP_SETTING_NAME as TypeAppSettingsNames ?? 
                                              'DEFAULT_SETTINGS' as TypeAppSettingsNames,
    adminPassKey: process.env.ADMIN_PASSKEY ?? '',
    masterAdminKey: process.env.MASTER_ADMIN_KEY ?? '',
    adminPassKeyLength: safeParseInt(process.env.ADMIN_PASSKEY_LENGTH, 10),
    masterAdminKeyLength: safeParseInt(process.env.MASTER_ADMIN_KEY_LENGTH, 10),
    maxAllowedSystemAdmins: safeParseInt(process.env.MAX_ALLOWED_SYSTEM_ADMINS, 10) ?? 1, //default to 1 if not set
  },

  webhook: {
    verifyToken: process.env.WEBHOOK_VERIFY_TOKEN ?? '', // token to verify webhook handshake
    //note: webhook url is programatically detected based on NODE_ENV.
    //See ORIGINAL_WEBHOOK_URL in appConfig.ts file
    url_dev: process.env.WEBHOOK_URL_DEV ?? '',        //webhook endpoint in dev mode
    url_prod: process.env.WEBHOOK_URL_PROD ?? '',     //webhook endpoint in production mode
    path: process.env.WEBHOOK_PATH ?? '/webhook',
  },
  whatsapp: {
    appId: process.env.META_APP_ID ?? '',     //Meta App ID
    appSecret: process.env.META_APP_SECRET ?? '',             //App Secret (optional security/OAuth)
    appToken: process.env.META_APP_TOKEN ?? '',             //whatsapp App token
    graphApiVersion: process.env.GRAPH_API_VERSION ?? 'v23.0',
  },
  ngrok: {
    token: process.env.NGROK_AUTHTOKEN ?? ''
  },

};

 //validate config variable to detect if required 
 //variables are missing
  try {
    validateConfig(config);
  } catch (error: any) {
    console.error(error.message);
    process.exit(1);
  }

export default config;

//Most commonly used env variables
//Environment check
export const isDevMode: boolean = config.server.env === config.server.modeKey.dev;
export const isProdMode: boolean = config.server.env === config.server.modeKey.prod;
export const isTestMode: boolean = config.server.env === config.server.modeKey.test;
export const currentEnv: EnvironmentMode = config.server.env as EnvironmentMode || 
                                            config.server.modeKey.dev;
export const ORIGINAL_WEBHOOK_URL = isProdMode
        ? config.webhook.url_prod
        : config.webhook.url_dev