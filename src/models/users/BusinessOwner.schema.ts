import { Schema } from 'mongoose';
import { IBusinessOwner } from '@/types/users/IUsers.type';
import { VerificationStatus } from '@/types/users/IUsers.type';
import { formatString, sanitizeString } from '@/utils/helpers/validations.helper';
import { validateEmail } from '@/utils/helpers/joi.helper';
import { validatePhoneNumber } from '@/models/validators/validator.helpers';
import { getMongooseSchemaOptions } from '@/models/services/schemaOptions';
import { UserBaseFields } from '@/models/services/BaseUserFields';

export const BusinessOwnerSchema = new Schema<IBusinessOwner>({
  // Embedded base user fields
  ...UserBaseFields,
  
  // Business profile
  businessProfile: {
    companyName: { 
      type: String,
      required: [true, "Company name is required for business owners."],
      minlength: [2, "Company name must be at least 2 characters."],
      maxlength: [100, "Company name cannot exceed 100 characters."],
      trim: true,
      set: (value: string) => sanitizeString(formatString(value, 1)),
    },
    businessType: {
      type: String,
      required: [true, "Business type is required."],
      enum: ['individual', 'company', 'organization'],
    },
    taxId: {
      type: String,
      trim: true,
    },
    location: { 
      type: String,
   //   required: [true, "Location is required."],
      minlength: [2, "Location must be at least 2 characters."],
      maxlength: [100, "Location cannot exceed 100 characters."],
      trim: true,
      set: (value: string) => sanitizeString(formatString(value, 1)),
    },
    
    // Contact details
    contactDetails: {
      companyPhone: { 
        type: String,
        required: [true, "Company phone is required."],
        validate: {
          validator: validatePhoneNumber,
          message: "Invalid mobile number format",
        },
        trim: true,
        set: (value: string) => sanitizeString(value),
      },
      companyEmail: { 
        type: String,
        required: [true, "Company email is required."],
        validate: {
          validator: function (v: string) {
            const emailValidation = validateEmail(true);
            const { error } = emailValidation.validate(v); 
            return !error;
          },
          message: (props) => `${props.value} is not a valid email address!`,
        },
        set: (value: string) => formatString(value, 3),
      },
      companyAddress: { 
        type: String,
        required: [true, "Company address is required."],
        minlength: [10, "Company address must be at least 10 characters."],
        maxlength: [200, "Company address cannot exceed 200 characters."],
        trim: true,
        set: (value: string) => sanitizeString(formatString(value, 4)),
      },
    },
    
    description: { 
      type: String,
      maxlength: [500, "Description cannot exceed 500 characters."],
      trim: true,
      set: (value: string) => sanitizeString(formatString(value, 4)),
    },
    logoUrl: { 
      type: String,
      trim: true,
      maxlength: [450, "Logo URL is too long."],
      set: (value: string) => sanitizeString(formatString(value, 3)),
    },
    verificationDocs: [{ 
      type: String,
      trim: true,
      maxlength: [450, "Document URL is too long."],
      set: (value: string) => sanitizeString(formatString(value, 3)),
    }],
    serviceCategories: [{ 
      type: String,
     // required: [true, "At least one service category is required."],
      trim: true,
      maxlength: [100, "Category name is too long."],
      set: (value: string) => sanitizeString(formatString(value, 4)),
    }],
    
    // Business operations
    businessHours: {
      monday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      tuesday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      wednesday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      thursday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      friday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      saturday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      sunday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
    },
  },
  
  verificationStatus: {
    type: String,
    enum: Object.values(VerificationStatus),
    default: VerificationStatus.PENDING
  },
  
  // Business management
  staffLimit: {
    type: Number,
    default: 5,
  },
  subscriptionPlan: {
    type: String,
    enum: ['free', 'basic', 'premium', 'enterprise'],
    default: 'free',
  },
  subscriptionExpiry: {
    type: Date,
  },
}, { 
  ...getMongooseSchemaOptions<IBusinessOwner>(),
  collection: 'business_owners'
});

// Indexes
BusinessOwnerSchema.index({ verificationToken: 1 });
BusinessOwnerSchema.index({ verificationTokenExpires: 1 });
BusinessOwnerSchema.index({ email: 1 }, { unique: true });
BusinessOwnerSchema.index({ isVerified: 1 });
BusinessOwnerSchema.index({ isSuspended: 1 });
BusinessOwnerSchema.index({ isBlocked: 1 });
BusinessOwnerSchema.index({ isActive: 1 });
BusinessOwnerSchema.index({ 'businessProfile.contactDetails.companyEmail': 1 }, { unique: true });
BusinessOwnerSchema.index({ 'businessProfile.contactDetails.companyPhone': 1 }, { unique: true });
BusinessOwnerSchema.index({ business: 1 });
BusinessOwnerSchema.index({ role: 1, business: 1 });
BusinessOwnerSchema.index({ phone: 1, business: 1 });
BusinessOwnerSchema.index({ phone: 1, email: 1 });
