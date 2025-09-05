import initialConnectSchema from '@/models/InitialConnect.schema';
import { Schema } from 'mongoose';
import fileSchema from '@/models/services/File.schema';
import roleSchema from '@/models/RBAC/Role.schema';
import permissionSchema from '@/models/RBAC/Permission.schema';
import userPermissionSchema from '@/models/RBAC/UserPermission.schema';
import userStatusHistorySchema from '@/models/users/UserStatusHistory.schema';
import { systemSettingsSchema } from '@/models/SystemSettings.schema';
import { BusinessOwnerSchema } from '@/models/users/BusinessOwner.schema';
import { CustomerSchema } from '@/models/users/Customer.schema';
import { StaffSchema } from '@/models/users/Staff.schema';
import whatsAppSchema from '@/models/WhatsApp/WhatsApp.schema';
import whatsAppConversationSchema from '@/models/WhatsApp/Conversation.schema';
import whatsAppMessageSchema from '@/models/WhatsApp/Message.schema';

// Define type for schema entries
type SchemaEntry = {
  name: string;
  schema: Schema;
};

// Export all schemas as name/schema pair
const schemaModule: SchemaEntry[] = [
  //basic info of any newly registered business are stored here for easy multi-tenant access
  { 
    name: 'InitialConnect', 
    schema: initialConnectSchema
  },
  
  // User schemas
  //note: Admin schema not included here
  //Admin schema is set in default database which is not multi-tenant aware
  { 
    name: 'User', 
    schema: CustomerSchema, //user schema default to customer schema
  },
  { 
    name: 'BusinessOwner', 
    schema: BusinessOwnerSchema,
  },
  { 
    name: 'Customer', 
    schema: CustomerSchema
  },
  { 
    name: 'Staff',  
    schema: StaffSchema
  },

  //operational schemas
  { 
    name: 'File',
    schema: fileSchema,
  },
  { 
    name: 'Role',
    schema: roleSchema,
  },
  { 
    name: 'Permission',
    schema: permissionSchema,
  },
  { 
    name: 'UserPermission',
    schema: userPermissionSchema,
  },
  { 
    name: 'UserStatusHistory',
    schema: userStatusHistorySchema,
  },
  { 
    name: 'SystemSettings',
    schema: systemSettingsSchema,
  },
  { 
    name: 'WhatsApp',
    schema: whatsAppSchema,
  },
  { 
    name: 'WhatsAppConversation',
    schema: whatsAppConversationSchema,
  },
  { 
    name: 'WhatsAppMessage',
    schema: whatsAppMessageSchema,
  },

  // Other schemas here
];

export default schemaModule;