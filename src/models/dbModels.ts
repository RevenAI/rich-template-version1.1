/**
 * Centralized registry of all application model names
 * Used for consistent references across the app
 */

export const ModelNames = {
  // User models
  BUSINESS_OWNER: 'BusinessOwner',
  CUSTOMER: 'Customer',
  STAFF: 'Staff',
  USER: 'User',

  // Other operational models
  // ...

  // Settings and configuration models
  SYSTEM_SETTINGS: 'SystemSettings',
  INITIAL_CONNECT: 'InitialConnect',
  FILE: 'File',
  ROLE: 'Role',
  PERMISSION: 'Permission',
  USER_PERMISSION: 'UserPermission',
  USER_STATUS_HISTORY: 'UserStatusHistory',
  WHATSAPP: 'WhatsApp',
  WHATSAPP_CONVERSATION: 'WhatsAppConversation',
  WHATSAPP_MESSAGE: 'WhatsAppMessage',

//===============================================================================================
  // App configuration models (non-tenant DB)
//===============================================================================================
  ADMIN: 'Admin',
  BUSINESS: 'Business',
  CLIENT_INFO: 'ClientInfo',
  REG_PERMIT: 'RegPermit',
  APP_SETTINGS: 'AppSettings',
  
} as const;


