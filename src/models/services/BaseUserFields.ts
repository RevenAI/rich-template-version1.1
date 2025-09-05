import { Schema } from 'mongoose';
import { 
  formatString,
  sanitizeString,  
} from '@/utils/helpers/validations.helper';
import { validateEmail } from '@/utils/helpers/joi.helper';
import { userRoles } from '@/lib/userRoles';
import { ALL_USER_STATUSES, gender, userStatus } from '@/lib/common.lib';
import { validatePhoneNumber } from '../validators/validator.helpers';
import type { SchemaDefinition, SchemaDefinitionType } from 'mongoose';
import type { IUser, UserRole } from '@/types/users/IUsers.type';

const ROLE_ARRAY = Object.values(userRoles).map(role => formatString(role, 3)) as UserRole[]; 
const GENDER_ARRAY = Object.values(gender).map(g => formatString(g, 3));

export const UserBaseFields: SchemaDefinition<SchemaDefinitionType<IUser>> = {
  firstName: {
    type: String,
    required: [true, "First Name is required."],
    minlength: [2, "First Name must be at least 2 characters."],
    maxlength: [50, "First Name cannot exceed 50 characters."],
    trim: true,
    set: (value: string) => sanitizeString(formatString(value, 2)), 
  },
  surname: {
    type: String,
    required: [true, "Surname is required."],
    minlength: [2, "Surname must be at least 2 characters."], 
    maxlength: [50, "Surname cannot exceed 50 characters."],
    trim: true,
    set: (value: string) => sanitizeString(formatString(value, 1)),
  },
  middleName: {
    type: String,
    maxlength: [50, "Middle Name cannot exceed 50 characters."],
    trim: true,
    set: (value: string) => sanitizeString(formatString(value, 2)),
  },
  email: {
    type: String,
    required: [true, "Email is required."],
    validate: {
      validator: function (v: string) {
        const emailValidation = validateEmail(true);
        const { error } = emailValidation.validate(v);
        return !error;
      },
      message: (props: { value: string }) => `${props.value} is not a valid email address!`,
    },
    set: (value: string) => formatString(value, 3),
  },
  phone: {
    type: String,
    required: [true, "Phone number is required."],
    validate: {
      validator: validatePhoneNumber,
      message: "Invalid mobile number format",
    },
    maxlength: [50, 'Phone number cannot exceed 50 characters'],
    trim: true,
    set: (value: string) => sanitizeString(value),
  },
  dateOfBirth: {
    type: Date,
  },
  gender: {
    type: String,
    enum: GENDER_ARRAY,
    required: [true, 'Gender is required']
  },
  address: {
    street: String,
    city: String,
    state: String,
    postalCode: String,
    country: String,
  },
  password: {
    type: String,
    required: [true, "Password is required."],
    minlength: [8, "Password must be at least 8 characters."],
    select: false
  },
  role: [{ 
    type: String, 
    enum: ROLE_ARRAY,
  }],
  passkey: {
    type: String,
    maxlength: [100, "Middle Name cannot exceed 100 characters."],
    trim: true,
    set: (value: string) => sanitizeString(formatString(value, 1)),
  },
  bio: {
    type: String,
    maxlength: [600, "Bio must be at most 500 characters."],
    trim: true,
    set: (value: string) => sanitizeString(value),
  },
  business: {
    type: Schema.Types.ObjectId,
  },
  status: {
    type: String,
    enum: ALL_USER_STATUSES,
    default: userStatus.soft.REG_PENDING
  },
  isVerified: { type: Boolean, default: false },
  isSuspended: { type: Boolean, default: false },
  isBlocked: { type: Boolean, default: false },
  isActive: { type: Boolean, default: false },
  lastLogin: { type: Date },
  verificationToken: { type: String, select: false },
  verificationTokenExpires: { type: Date, select: false },
  profilePicture: {
    type: String,
    trim: true,
    maxlength: [450, "Profile picture URL is too long."],
    set: (value: string) => sanitizeString(formatString(value, 3)),
  },
  timezone: { type: String, default: 'UTC' },
  preferredLanguage: { type: String, default: 'en' },
  notificationPreferences: {
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: true },
    push: { type: Boolean, default: true },
  },

   //latest conversation state for fast meta webhook lookup
   //in WhatsApp
  lastConversationId: { type: String },
  lastConversationExpiresAt: { type: Date },
  lastConversationOrigin: { type: String, enum: ["user_initiated", "business_initiated", "referral"] }
};
