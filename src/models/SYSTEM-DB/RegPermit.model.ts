import { Schema, model, Document } from 'mongoose';
import { UserRole } from '@/types/users/IUsers.type';
import { userRoles } from '@/lib/userRoles';
import {
  formatString,
  sanitizeString,
} from '@/utils/helpers/validations.helper';
import { AppSettingsNames, TypeAppSettingsNames } from '@/lib/common.lib';

export interface IRegPermit extends Document {
  email: string;
  role: UserRole;
  phone: string;
  slug: string;
  settingsName: TypeAppSettingsNames;
  hasRegistered: boolean;
  createdAt: Date;
  updatedAt: Date;
}

//normalize settings and export it for further use
export const settingsNamesUpper = Object.values(AppSettingsNames).map(s => formatString(s, 1));

const RegPermitSchema = new Schema<IRegPermit>(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
    },
    role: {
      type: String,
      required: [true, 'Role is required'],
      enum: Object.values(userRoles),
    },
    settingsName: {
      type: String,
      required: [true, 'Settings Name is required'],
      enum: settingsNamesUpper,
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9-]+$/, 'Slug can only contain letters, numbers, and hyphens'],
      maxlength: [300, 'Business name cannot exceed 500 characters'],
      set: (value: string) => sanitizeString(formatString(value, 3)),
    },
    hasRegistered: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Indexes
RegPermitSchema.index({ email: 1 }, { unique: true });
RegPermitSchema.index({ phone: 1 });
RegPermitSchema.index({ slug: 1 });
RegPermitSchema.index({ role: 1 });

const RegPermit = model<IRegPermit>('RegPermit', RegPermitSchema);

export default RegPermit;