import config from "@/config/appConfig";

// All permitted keys expected in the request headers
export const permitedHeaders = {
    userRole: config.user.userRoleKey,
    registrationPermission: config.registration.regPermitKey
} as const;

// union type of keys
export type PermitedHeaders = keyof typeof permitedHeaders;

// union type of VALUES instead:
export type PermitedHeaderValues = typeof permitedHeaders[PermitedHeaders];

//===============================================================
export const logLevels = {
    info: 'info',
    warn: 'warn',
    error: 'error',
    debug: 'debug',
  } as const;

//===============================================================
//object values for current user status
export const userStatus = {
    soft: {
      ONLINE: 'online',
      OFFLINE: 'offline',
      REG_PENDING: "pending-verification",
    },
    serious: { 
      SUSPENSION: 'suspension' 
    },
    critical: {
      BLOCK: 'block',
      DELETION: 'deletion',
    },
    forgive: {
      RESTORATION: 'restoration'
    }
} as const;

// Flatten to single array of all status values
export const ALL_USER_STATUSES = Object.values(userStatus)
  .flatMap(category => Object.values(category));

  export type TypeAllUserStatuses = typeof ALL_USER_STATUSES[number];

// Result: 
// ['online', 'offline', 'pending-verification', 'suspension', 'block', 'deletion', 'restoration']

//===============================================================
//app settings names
export const AppSettingsNames = {
  DEFAULT_SETTINGS: 'Default_Settings',
  PUBLIC_SETTINGS: 'Public_Settings'
} as const;
export type TypeAppSettingsNames = typeof AppSettingsNames[keyof typeof AppSettingsNames];

//===============================================================
//user gender
export const gender = {
  MALE: 'male',
  FEMALE: 'female'
} as const;
export type Gender = typeof gender[keyof typeof gender];

//===============================================================
//boolen flag used in the ap with intentional default value
export const flags = {
  fetchSettings: true,
  checkNotCASLauth: false,
  //more flags here
} as const
export type Flags = typeof flags[keyof typeof flags];
//===============================================================

export const whatsAppStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type WhatsAppStatus = typeof whatsAppStatus[keyof typeof whatsAppStatus];
//===============================================================

export const notifications = {
  EMAIL: 'email',
  WHATSAPP: 'whatsapp',
  NO_NOTIFICATION: 'no_notification'
} as const;

export type Notifications = typeof notifications[keyof typeof notifications]
//===============================================================
//WhatsApp Messages

// Message types
export const MESSAGE_TYPES = {
  TEXT: "text",
  IMAGE: "image",
  AUDIO: "audio",
  VIDEO: "video",
  DOCUMENT: "document",
  BUTTON: "button",
  TEMPLATE: "template",
  OTHER: "other",
} as const;

export type MessageType = typeof MESSAGE_TYPES[keyof typeof MESSAGE_TYPES];

// Message direction
export const MESSAGE_DIRECTIONS = {
  INBOUND: "inbound",
  OUTBOUND: "outbound",
} as const;

export type MessageDirection = typeof MESSAGE_DIRECTIONS[keyof typeof MESSAGE_DIRECTIONS];

// Message status
export const MESSAGE_STATUS = {
  SENT: "sent",
  DELIVERED: "delivered",
  READ: "read",
  FAILED: "failed",
} as const;

export type MessageStatus = typeof MESSAGE_STATUS[keyof typeof MESSAGE_STATUS];

//whatsapp conversation
export const conversationOrigin = {
    USER_INITIATED: "user_initiated",
    BUSINESS_INITIATED: "business_initiated",
    REFERRAL: "referral",
} as const;

export type ConversationOrigin = typeof conversationOrigin[keyof typeof conversationOrigin];
//===============================================================
//default user values for user registration if required but not privided
export const defaultUserValues = {
  FIRST_NAME: config.system_services.defaultUserData.firstName,
  SURNAME: config.system_services.defaultUserData.surname,
  GENDER: config.system_services.defaultUserData.gender,
  EMAIL: config.system_services.defaultUserData.email,
  PHONE: config.system_services.defaultUserData.phoneNumber,
  PASSWORD: config.system_services.defaultUserData.password,
  BIO: config.system_services.defaultUserData.bio,
} as const;
//===============================================================
