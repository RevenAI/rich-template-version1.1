import mongoose, { Schema } from 'mongoose';
import permissionSchema, { IPermission } from '@/models/RBAC/Permission.schema';
import { userRolesValues } from '@/lib/userRoles';
import { formatString } from '@/utils/helpers/validations.helper';
import { mongooseObjectId } from '@/types/schema/mongoose';
import { UserRole } from '@/types/users/IUsers.type';

export interface IRole {
  name: (typeof userRolesValues)[number]; //restrict to enum values
  business: mongooseObjectId;
  hierarchyLevel: number;
  permissions: IPermission[];
  createdAt?: Date;
  updatedAt?: Date;
}

// Define hierarchy levels
const HIERARCHY_LEVELS: Record<string, number> = {
  SUPER_ADMIN: 100,
  ADMIN: 90,
  TEACHER: 70,
  STUDENT: 50,
  PARENT: 30,
  USER: 10
};

// Define the schema (without creating/exporting a model)
const roleSchema = new Schema<IRole>({
  name: { 
    type: String,
    required: true,
    enum: userRolesValues.map(r => formatString(r, 3)),
    validate: {
      validator: function(v: string) {
        return userRolesValues.includes(v as UserRole);
      },
      message: `Role name must be one of: ${userRolesValues.join(', ')}`
    }
  },
  business: { 
    type: Schema.Types.ObjectId,
    required: true,
    validate: {
      validator: function(v: mongoose.Types.ObjectId) {
        return mongoose.Types.ObjectId.isValid(v);
      },
      message: 'Invalid business reference'
    }
  },
  hierarchyLevel: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
    default: function(this: { name: string }) {
      return HIERARCHY_LEVELS[this.name] || 0;
    }
  },
  permissions: {
    type: [permissionSchema],
    default: [],
    validate: {
      validator: function(v: typeof permissionSchema[]) {
        return Array.isArray(v);
      },
      message: 'Permissions must be an array'
    }
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes (same as original)
roleSchema.index({ name: 1, business: 1 }, { unique: true });
roleSchema.index({ business: 1 });
roleSchema.index({ hierarchyLevel: -1 });

export default roleSchema; 