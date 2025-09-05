import mongoose, { Schema } from 'mongoose';
import { IAdmin } from '@/types/users/IUsers.type';
import { getMongooseSchemaOptions } from '@/models/services/schemaOptions';
import { UserBaseFields } from '@/models/services/BaseUserFields';

const AdminSchema = new Schema<IAdmin>({
  // Embedded base user fields
  ...UserBaseFields,  
   //can add more admin fields here
    masterCode: {
      type: String,
      trim: true,
    },
    isMaster: {
          type: Boolean,
          default: false
    }
  },
{ 
  ...getMongooseSchemaOptions<IAdmin>(),
  collection: 'admin'
});

// Indexes
AdminSchema.index({ email: 1 }, { unique: true });
AdminSchema.index({ isVerified: 1 });
AdminSchema.index({ isSuspended: 1 });
AdminSchema.index({ isBlocked: 1 });
AdminSchema.index({ isActive: 1 });
AdminSchema.index({ isMaster: 1 });
AdminSchema.index({ business: 1 });
AdminSchema.index({ role: 1 });

const Admin = mongoose.model<IAdmin>('Admin', AdminSchema);
export default Admin;
