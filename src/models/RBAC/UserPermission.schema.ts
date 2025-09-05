import mongoose, { Schema } from 'mongoose';
import permissionSchema, { IPermission } from '@/models/RBAC/Permission.schema';
import { actions, subjects } from '@/services/CASL/authCaslData';
import { ModelNames } from '@/models/dbModels';
import { formatString } from '@/utils/helpers/validations.helper';
import { mongooseObjectId } from '@/types/schema/mongoose';

// Map user models to roles
const userModelToRole = {
  BusinessOwner: ModelNames.BUSINESS_OWNER,
  Customer: ModelNames.CUSTOMER,
  Staff: ModelNames.STAFF,
  User: ModelNames.USER
} as const;

// Define type for user model keys
export type UserModelKey = keyof typeof userModelToRole;

// Define the IUserPermission interface
export interface IUserPermission {
  user: mongooseObjectId;
  userModel: UserModelKey;
  business: mongooseObjectId;
  baseRole: string; 
  permissions: IPermission[];
  isElevated: boolean;
  inverted: boolean; // Indicates if the permissions are inverted
  expiresAt: Date | null;
  grantedBy: mongooseObjectId;
  grantedByModel: UserModelKey;
  createdAt?: Date;
  updatedAt?: Date;
}

const userPermissionSchema = new Schema<IUserPermission>({
  user: {
    type: Schema.Types.ObjectId,
    required: true,
    refPath: 'userModel',
    validate: {
      validator: function(v: any) {
        return mongoose.Types.ObjectId.isValid(v);
      },
      message: 'Invalid user reference'
    }
  },
  userModel: {
    type: String,
    required: true,
    enum: Object.keys(userModelToRole)
  },
  business: { 
    type: Schema.Types.ObjectId,
    required: true,
    validate: {
      validator: function(v: any) {
        return mongoose.Types.ObjectId.isValid(v);
      },
      message: 'Invalid business reference'
    }
  },
  baseRole: { 
    type: String,
    required: true,
    enum: Object.values(userModelToRole).map(r => formatString(r, 3))
  },
  permissions: {
    type: [permissionSchema],
    default: [],
    validate: {
      validator: function(v: any[]) {
        return Array.isArray(v);
      },
      message: 'Permissions must be an array'
    }
  },
  isElevated: {
    type: Boolean,
    default: function(this: any) {
      return this.permissions.some((perm: any) => 
        perm.actions.includes(actions.MANAGE) || 
        perm.subject === subjects.ALL
      );
    }
  },
  expiresAt: { 
    type: Date,
    default: null,
    validate: {
      validator: function(v: any) {
        return v === null || v instanceof Date;
      },
      message: 'Expiration must be a valid date or null'
    }
  },
  grantedBy: { 
    type: Schema.Types.ObjectId, 
    required: true,
    refPath: 'grantedByModel',
    validate: {
      validator: function(v: any) {
        return mongoose.Types.ObjectId.isValid(v);
      },
      message: 'Invalid grantor reference'
    }
  },
  grantedByModel: {
    type: String,
    required: true,
    enum: Object.keys(userModelToRole)
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
userPermissionSchema.index({ user: 1, business: 1 }, { unique: true });
userPermissionSchema.index({ business: 1, baseRole: 1 });
userPermissionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
userPermissionSchema.index({ isElevated: 1 });

// Virtual for easier user access
userPermissionSchema.virtual('userDoc', {
  ref: function(this: any) { return this.userModel; },
  localField: 'user',
  foreignField: '_id',
  justOne: true
});

export default userPermissionSchema;