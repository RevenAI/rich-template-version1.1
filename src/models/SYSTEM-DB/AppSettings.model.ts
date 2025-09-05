import {
  formatString,
  sanitizeString,
  validateAndSanitizeBoolean
} from "@/utils/helpers/validations.helper";
import mongoose, { Schema } from "mongoose";

const AuthenticationSettingsSchema = new Schema({
  requireEmailVerification: {
    type: Boolean,
    default: true,
    set: validateAndSanitizeBoolean
  },
  requirePhoneVerification: {
    type: Boolean,
    default: false,
    set: validateAndSanitizeBoolean
  },
  allowSocialLogin: {
    type: Boolean,
    default: true,
    set: validateAndSanitizeBoolean
  },
  allowPassKey: {
    type: Boolean,
    default: null,
    set: validateAndSanitizeBoolean
  },
  sessionTimeoutMinutes: {
    type: Number,
    default: 30,
    min: 1,
    max: 1440 // 24 hours
  },
  failedLoginAttempts: {
    type: Number,
    default: 5,
    min: 1,
    max: 20
  },
  accountLockoutMinutes: {
    type: Number,
    default: 30,
    min: 1,
    max: 1440
  },
  passwordPolicy: {
    minLength: { type: Number, default: 8 },
    requireUppercase: { type: Boolean, default: true },
    requireNumber: { type: Boolean, default: true },
    requireSpecialChar: { type: Boolean, default: true }
  }
}, { _id: false });

const NotificationSettingsSchema = new Schema({
  emailNotifications: {
    enabled: { type: Boolean, default: true },
    fromEmail: { type: String, trim: true },
    fromName: { type: String, trim: true }
  },
  pushNotifications: {
    enabled: { type: Boolean, default: false }
  },
  smsNotifications: {
    enabled: { type: Boolean, default: false },
    provider: { type: String, enum: ['twilio', 'aws', 'other'], default: 'twilio' }
  }
}, { _id: false });

const FileStorageSettingsSchema = new Schema({
  maxUploadSizeMB: {
    type: Number,
    default: 10,
    min: 1,
    max: 100 // 100MB max
  },
  allowedFileTypes: {
    type: [String],
    default: ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx']
  },
  storageProvider: {
    type: String,
    enum: ['local', 'aws', 'google', 'azure'],
    default: 'local'
  }
}, { _id: false });

const AppSettingsSchema = new Schema({
  // Core App Settings (Global configuration)
  settingsName: {
    type: String,
    required: true,
    trim: true,
    set: (value: string) => sanitizeString(formatString(value, 1))
  },
  appName: {
    type: String,
    required: true,
    trim: true,
    set: (value: string) => sanitizeString(formatString(value, 1))
  },
  appVersion: {
    type: String,
    required: true,
    trim: true,
    set: (value: string) => sanitizeString(formatString(value, 1))
  },
  isMaintenanceMode: {
    type: Boolean,
    default: false,
    set: validateAndSanitizeBoolean
  },
  timezone: {
    type: String,
    default: 'UTC'
  },
  defaultLocale: {
    type: String,
    default: 'en-US'
  },

  // Global Feature Flags
  features: {
    multiTenancy: { type: Boolean, default: true },
    analyticsDashboard: { type: Boolean, default: true },
    multiLanguageSupport: { type: Boolean, default: false },
    darkMode: { type: Boolean, default: true }
  },

  // Default Module Settings (Can be overridden by tenant)
  authentication: AuthenticationSettingsSchema,
  notifications: NotificationSettingsSchema,
  fileStorage: FileStorageSettingsSchema,

  // Default Security Settings
  security: {
    requireHTTPS: { type: Boolean, default: true },
    enableCSP: { type: Boolean, default: true },
    enableHSTS: { type: Boolean, default: true },
    cookieSecure: { type: Boolean, default: true }
  },

  // API Settings
  apiSettings: {
    rateLimit: {
      enabled: { type: Boolean, default: true },
      windowMs: { type: Number, default: 15 * 60 * 1000 }, // 15 minutes
      maxRequests: { type: Number, default: 100 }
    },
    enableSwagger: { type: Boolean, default: false }
  },

  // Audit Logging
  auditLog: {
    enabled: { type: Boolean, default: true },
    retentionDays: { type: Number, default: 90, min: 1, max: 365 }
  }

}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Index for unique app settings
AppSettingsSchema.index({ settingsName: 1 }, { unique: true });
AppSettingsSchema.index({ appName: 1 });

const AppSettings = mongoose.model('AppSettings', AppSettingsSchema);
export default AppSettings;