/* import { systemSettingsSchema } from "@/models/SystemSettings.schema";
import { Document, Model, Schema, Types } from "mongoose";

interface ITenantAuthenticationSettings {
  requireEmailVerification: boolean | null;
  requirePhoneVerification: boolean | null;
  allowSocialLogin: boolean | null;
  sessionTimeoutMinutes: number | null;
  failedLoginAttempts: number | null;
  accountLockoutMinutes: number | null;
  passwordPolicy: {
    minLength: number | null;
    requireUppercase: boolean | null;
    requireNumber: boolean | null;
    requireSpecialChar: boolean | null;
  };
}

interface ITenantNotificationSettings {
  emailNotifications: {
    enabled: boolean | null;
    fromEmail: string | null;
    fromName: string | null;
  };
  pushNotifications: {
    enabled: boolean | null;
  };
  smsNotifications: {
    enabled: boolean | null;
    provider: 'twilio' | 'aws' | 'other' | null;
  };
}

interface ITenantFileStorageSettings {
  maxUploadSizeMB: number | null;
  allowedFileTypes: string[] | null;
  storageProvider: 'local' | 'aws' | 'google' | 'azure' | null;
}

interface ISystemSettings extends Document {
  // Tenant Reference
  tenantId: Types.ObjectId;

  // Tenant-specific overrides
  isActive: boolean;
  isMaintenanceMode: boolean | null;
  allowSelfDeletion: boolean;
  timezone: string | null;
  locale: string | null;

  // Tenant Feature Flags
  features: {
    analyticsDashboard: boolean | null;
    multiLanguageSupport: boolean | null;
    darkMode: boolean | null;
  };

  // Tenant Module Settings
  authentication: ITenantAuthenticationSettings;
  notifications: ITenantNotificationSettings;
  fileStorage: ITenantFileStorageSettings;

  // Tenant Customization
  branding: {
    companyName?: string;
    logoUrl?: string;
    primaryColor: string | null;
    secondaryColor: string | null;
    customCSS?: string;
  };

  // Tenant-specific Security Settings
  security: {
    requireHTTPS: boolean | null;
    enableCSP: boolean | null;
    enableHSTS: boolean | null;
    cookieSecure: boolean | null;
  };

  // Tenant API Settings
  apiSettings: {
    rateLimit: {
      enabled: boolean | null;
      windowMs: number | null;
      maxRequests: number | null;
    };
  };

  // Tenant Audit Logging
  auditLog: {
    enabled: boolean | null;
    retentionDays: number | null;
  };

  // Tenant-specific integrations
  integrations: {
    paymentGateway: {
      provider: 'stripe' | 'paypal' | 'other' | null;
      apiKey?: string;
    };
    analytics: {
      googleAnalyticsId?: string;
    };
  };

  // Custom fields
  customSettings: Record<string, any>;

  // Mongoose timestamps
  createdAt: Date;
  updatedAt: Date;
}

interface ISystemSettingsModel extends Model<ISystemSettings> {}

// For use in your model definition
const SystemSettings = model<ISystemSettings, ISystemSettingsModel>(
  'SystemSettings', 
  systemSettingsSchema
);

export {
  ISystemSettings,
  ISystemSettingsModel,
  ITenantAuthenticationSettings,
  ITenantNotificationSettings,
  ITenantFileStorageSettings
}; */