import { TypeAppSettingsNames } from "@/lib/common.lib";
import { EmailConfig } from "@/types/config/EmailConfig.type";

export interface ServerConfig {
  port: number | string;
  host: string;
  env: string;
  shutdownTimeout: number;
  ipInfoToken: string;
  modeKey: {
    dev?: string;
    prod?: string;
    test?: string;
  }
}

export interface DatabaseConnectionConfig {
  maxPoolSize: number;
  minPoolSize: number;
  connectTimeoutMS: number;
  serverSelectionTimeoutMS: number;
  socketTimeoutMS: number;
  maxIdleTimeMS: number;
  retryAttempts: number;
  initialRetryDelay: number;
  maxRetryDelay: number;
  heartbeatFrequencyMS: number;
  appName: string;
  logoUrl: string;
  systemDbURI: string | null;
  systemDbURIDriverConfig: string | null;
  systemDbName: string | null;
  devSystemDbURI: string | null;
  devSystemDbURIDriverConfig: string | null;
  devSystemDbName: string | null;
  modelCacheTTL: number;
  dbConnRetryDelay: number;
  modelMaxCacheSizeInMemory: number;
  maxUses: number;
  maxLifetime: number;
  cleanUpInterval: number;
}

export interface BusinessConfig {
  headerKey: string;
  slugKey: string;
  queryParam: string;
  cookieName: string;
  subdomainIndex: number;
  regex: RegExp;
  defaultBusiness: string | null;
  maxIdentifierLength: number;
}

export interface UserConfig {
  userRoleKey: string;
}

export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message: string;
  trustProxy: boolean | undefined;
  skipSuccessfulRequests: boolean | undefined;
}

export interface JwtTokenExpiration {
  dev: number;
  prod: number;
  longer?: number;
}

export interface JwtTokenConfig {
  accessSecret: string | undefined;
  refreshSecret: string | undefined;
  refreshEndpoint: string | undefined;
  accessExpiresIn: JwtTokenExpiration;
  refreshExpiresIn: JwtTokenExpiration & { longer?: number };
 // cookie: {
 //   cookieMaxAgeRegular:number;
 //   cookieMaxAgeFor30Days: number;
 // }
}

export interface BusinessVerificationConfig {
  enable: boolean | undefined;
}

export interface CircuitBreakerConfig {
  failureThreshold: number;
  resetTimeout: number;
  halfOpenThreshold: number;
  timeout: number;
}

export interface HealthCheckConfig {
  interval: number;
  timeout: number;
  healthCheckPath: string;
  statusCheckPath: string;
  threshold: number;
}

export interface ControllerErrorLogs {
  commonError: string;
  catchBlockError: string;
  roleCreationErrors: string;
  cacheErrors: string;
  deletionErrors: string;
  caslCacheLog: string;
  caslLog: string;
}

export interface ControllerSuccessLogs {
  deletionSuccess: string;
}

export interface LoggingConfig {
  level: string;
  dbFile: string;
  accessFile: string;
  errorFile: string;
  auditFile: string;
  retryLogPath: string;
  controllerErrors: ControllerErrorLogs;
  controllerSuccess: ControllerSuccessLogs;
}

export interface TrackingConfig {
  enabled: boolean | undefined;
  interval: number;
  maxConnections: number;
  maxRecentBusinesses: number;
}

export interface RedisConfig {
  enabled: string | boolean;
  host: string | undefined;
  port: string | undefined;
  password: string | undefined;
  appSettingsCacheTTL: number;
}

export interface SystemServicesConfig {
  support_email: string | undefined;
  defaultUserData: {
      firstName: string;
      surname: string;
      gender: string;      
      email: string;     
      phoneNumber: string;  
      password: string;
      bio: string;
    }
}

export interface AuthCASLConfig {
  longTimeout: number;
  shortTimeout: number;
  schemaCacheTTL: number;
  maxConditionComplexity: number;
}

export interface RegPermitConfig {
    regPermitKey: string;
     emailPermKey: string;
}

export interface UploadsConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  secure: boolean;

  // File Upload Configuration
  maxFileSizeMB: number;
  maxFilesPerUser: number;
  maxStorageMBPerUser: number;
  allowedMimeTypes: string[];

  // Virus Scanning Configuration
  antivirusEnabled: boolean;
  antivirusCommand: string;
  clamAVHost: string;
  clamAVPort: number;

  // Rate Limiting
  fileUploadRateLimit: number;
  fileDownloadRateLimit: number;

  // Temporary Storage
  tempUploadDir: string;
}

export interface CSPConfig {
    cspReportUri?: string;
    cspReportGroup?: string;
    enabled?: boolean;
}

export interface RetryServiceConfig {
      maxAttempts: number;
      baseDelayMs: number;
      maxDelayMs:number;
      jitterFactor: number;
      timeoutMs: number;
}

export interface ClientConfig {
   frontendUrl: string
}

export interface SettingsConfig {
    appSettingsName: TypeAppSettingsNames;
    adminPassKey: string;
    masterAdminKey: string;
    adminPassKeyLength: number;
    masterAdminKeyLength: number;
    maxAllowedSystemAdmins: number;
}

export interface WebhookConfig {
    verifyToken: string;
    url_dev: string;
    url_prod: string;
    path: string;
}

export interface WhatsAppConfig {
    appId: string;                  
    appSecret: string;
    graphApiVersion: string; 
    appToken: string;        
}

export interface NGrokConfig {
  token: string;
}

export default interface AppConfig {
  server: ServerConfig;
  connection: DatabaseConnectionConfig;
  business: BusinessConfig;
  user: UserConfig;
  rateLimit: RateLimitConfig;
  jwtToken: JwtTokenConfig;
  businessVerification: BusinessVerificationConfig;
  circuitBreaker: CircuitBreakerConfig;
  healthCheck: HealthCheckConfig;
  logging: LoggingConfig;
  tracking: TrackingConfig;
  redis: RedisConfig;
  system_services: SystemServicesConfig;
  authCASL: AuthCASLConfig;
  registration: RegPermitConfig;
  email: EmailConfig;
  uploads: UploadsConfig;
  csp: CSPConfig;
  retryService: RetryServiceConfig;
  client: ClientConfig;
  settings: SettingsConfig;
  webhook: WebhookConfig;
  whatsapp: WhatsAppConfig;
  ngrok: NGrokConfig;
}

// For the environment mode checks
export type EnvironmentMode = 'development' | 'production' | 'test';