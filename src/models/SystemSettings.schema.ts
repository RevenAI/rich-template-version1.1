import { Schema, Model, Types, Document } from "mongoose";
import {
  validateAndSanitizeBoolean
} from "@/utils/helpers/validations.helper";

// Interface for Tenant Authentication Settings
interface ITenantAuthenticationSettings {
  requireEmailVerification: boolean | null;
  requirePhoneVerification: boolean | null;
  allowSocialLogin: boolean | null;
  allowPassKey: boolean | null;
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

const TenantAuthenticationSettingsSchema = new Schema<ITenantAuthenticationSettings>({
  requireEmailVerification: {
    type: Boolean,
    default: null,
    set: validateAndSanitizeBoolean
  },
  requirePhoneVerification: {
    type: Boolean,
    default: null,
    set: validateAndSanitizeBoolean
  },
  allowSocialLogin: {
    type: Boolean,
    default: null,
    set: validateAndSanitizeBoolean
  },
  allowPassKey: {
    type: Boolean,
    default: null,
    set: validateAndSanitizeBoolean
  },
  sessionTimeoutMinutes: {
    type: Number,
    default: null,
    min: 1,
    max: 1440
  },
  failedLoginAttempts: {
    type: Number,
    default: null,
    min: 1,
    max: 20
  },
  accountLockoutMinutes: {
    type: Number,
    default: null,
    min: 1,
    max: 1440
  },
  passwordPolicy: {
    minLength: { type: Number, default: null },
    requireUppercase: { type: Boolean, default: null },
    requireNumber: { type: Boolean, default: null },
    requireSpecialChar: { type: Boolean, default: null }
  }
}, { _id: false });

// Interface for Tenant Notification Settings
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

const TenantNotificationSettingsSchema = new Schema<ITenantNotificationSettings>({
  emailNotifications: {
    enabled: { type: Boolean, default: null },
    fromEmail: { type: String, trim: true, default: null },
    fromName: { type: String, trim: true, default: null }
  },
  pushNotifications: {
    enabled: { type: Boolean, default: null }
  },
  smsNotifications: {
    enabled: { type: Boolean, default: null },
    provider: { type: String, enum: ['twilio', 'aws', 'other', null], default: null }
  }
}, { _id: false });

// Interface for Tenant File Storage Settings
interface ITenantFileStorageSettings {
  maxUploadSizeMB: number | null;
  allowedFileTypes: string[] | null;
  storageProvider: 'local' | 'aws' | 'google' | 'azure' | null;
}

const TenantFileStorageSettingsSchema = new Schema<ITenantFileStorageSettings>({
  maxUploadSizeMB: {
    type: Number,
    default: null,
    min: 1,
    max: 100
  },
  allowedFileTypes: {
    type: [String],
    default: null
  },
  storageProvider: {
    type: String,
    enum: ['local', 'aws', 'google', 'azure', null],
    default: null
  }
}, { _id: false });

// Document Interface (for individual documents)
interface ISystemSettings extends Document {
  settingsName: string;
  tenantId: Types.ObjectId;
  isActive: boolean;
  isMaintenanceMode: boolean | null;
  allowSelfDeletion: boolean;
  timezone: string | null;
  locale: string | null;
  features: {
    analyticsDashboard: boolean | null;
    multiLanguageSupport: boolean | null;
    darkMode: boolean | null;
  };
  authentication: ITenantAuthenticationSettings;
  notifications: ITenantNotificationSettings;
  fileStorage: ITenantFileStorageSettings;
  branding: {
    companyName?: string;
    logoUrl?: string;
    primaryColor: string | null;
    secondaryColor: string | null;
    customCSS?: string;
  };
  security: {
    requireHTTPS: boolean | null;
    enableCSP: boolean | null;
    enableHSTS: boolean | null;
    cookieSecure: boolean | null;
  };
  apiSettings: {
    rateLimit: {
      enabled: boolean | null;
      windowMs: number | null;
      maxRequests: number | null;
    };
  };
  auditLog: {
    enabled: boolean | null;
    retentionDays: number | null;
  };
  integrations: {
    paymentGateway: {
      provider: 'stripe' | 'paypal' | 'other' | null;
      apiKey?: string;
    };
    analytics: {
      googleAnalyticsId?: string;
    };
  };
  customSettings: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// Model Interface (for the model itself)
interface ISystemSettingsModel extends Model<ISystemSettings> {}

// Main System Settings Schema
const systemSettingsSchema = new Schema<ISystemSettings, ISystemSettingsModel>({
  settingsName: {
    type: String
  },
  tenantId: {
    type: Schema.Types.ObjectId,
    required: true,
  },
  isActive: {
    type: Boolean,
    default: true,
    set: validateAndSanitizeBoolean
  },
  isMaintenanceMode: {
    type: Boolean,
    default: null,
    set: validateAndSanitizeBoolean
  },
  allowSelfDeletion: {
    type: Boolean,
    default: false,
    set: validateAndSanitizeBoolean
  },
  timezone: {
    type: String,
    default: null
  },
  locale: {
    type: String,
    default: null
  },
  features: {
    analyticsDashboard: { type: Boolean, default: null },
    multiLanguageSupport: { type: Boolean, default: null },
    darkMode: { type: Boolean, default: null }
  },
  authentication: TenantAuthenticationSettingsSchema,
  notifications: TenantNotificationSettingsSchema,
  fileStorage: TenantFileStorageSettingsSchema,
  branding: {
    companyName: { type: String, trim: true },
    logoUrl: { type: String, trim: true },
    primaryColor: { type: String, default: null },
    secondaryColor: { type: String, default: null },
    customCSS: { type: String, trim: true }
  },
  security: {
    requireHTTPS: { type: Boolean, default: null },
    enableCSP: { type: Boolean, default: null },
    enableHSTS: { type: Boolean, default: null },
    cookieSecure: { type: Boolean, default: null }
  },
  apiSettings: {
    rateLimit: {
      enabled: { type: Boolean, default: null },
      windowMs: { type: Number, default: null },
      maxRequests: { type: Number, default: null }
    }
  },
  auditLog: {
    enabled: { type: Boolean, default: null },
    retentionDays: { type: Number, default: null, min: 1, max: 365 }
  },
  integrations: {
    paymentGateway: {
      provider: { type: String, enum: ['stripe', 'paypal', 'other', null], default: null },
      apiKey: { type: String, trim: true, select: false }
    },
    analytics: {
      googleAnalyticsId: { type: String, trim: true }
    }
  },
  customSettings: {
    type: Schema.Types.Mixed,
    default: {}
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Index for tenant-specific settings
systemSettingsSchema.index({ tenantId: 1 }, { unique: true });

export {
  systemSettingsSchema,
  ISystemSettings,
  ISystemSettingsModel,
  ITenantAuthenticationSettings,
  ITenantNotificationSettings,
  ITenantFileStorageSettings
};