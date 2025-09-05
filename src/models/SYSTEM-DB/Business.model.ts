import Joi from 'joi';
import mongoose, { Schema, Document } from 'mongoose';
import {
  validateEmail,
} from '@/utils/helpers/joi.helper';
import {
  formatString,
  sanitizeString,  
} from '@/utils/helpers/validations.helper';

export interface IBusiness extends Document {
  name: string;
  phone: string;
  website?: string;
  email: string;
  slug: string;
  isActive: boolean;
  isApproved: boolean;
  customerPassKey: string;
  staffPassKey: string;
  deletedAt: Date | null;

  //fields for whatsapp data to persist in business collection
  //this is stored not on business registeration but
  //on creating whatsapp for the business
//  whatsAppBusinessAccountId?: string; //whatsapp accout id - usually the same for all business
//  whatsAppPhoneNumberId?: string; //WhatsApp Business API phone_number_id - This is should be unique per tenant - Usually the business phone number that must also be used for WABA
  
}

const BusinessSchema = new Schema<IBusiness>({
  name: {
    type: String,
    required: [true, 'Business name is required'],
    trim: true,
    maxlength: [100, 'Business name cannot exceed 100 characters'],
    set: (value: string) => sanitizeString(formatString(value, 1)),
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true,
    maxlength: [50, 'Business phone contact cannot exceed 50 characters'],
  },
    email: {
      type: String,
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
  website: {
    type: String,
    trim: true,
    validate: {
      validator: (v: string) => {
        const schema = Joi.string().uri({
          scheme: ['http', 'https']
        });
        return !schema.validate(v).error;
      },
      message: 'Invalid website URL format'
    }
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
  isActive: {
    type: Boolean,
    default: true
  },
  customerPassKey: {
    type: String,
  },
  staffPassKey: {
    type: String,
  },
  isApproved: {
    type: Boolean,
    default: true
  },
  deletedAt: { type: Date, default: null }
}, {
  timestamps: true,
  toJSON: { 
    virtuals: true,
   transform: function (doc, ret: Record<string, any>) {
    if ('__v' in ret) delete ret.__v;
    if ('createdAt' in ret) delete ret.createdAt;
    if ('updatedAt' in ret) delete ret.updatedAt;
    return ret;
  }
  }
});

// Indexes
BusinessSchema.index({ name: 'text' });
BusinessSchema.index({ slug: 1 }, { unique: true });
BusinessSchema.index({ email: 1 }, { unique: true });
BusinessSchema.index({ isActive: 1 });
BusinessSchema.index({ customerPassKey: 1 });
BusinessSchema.index({ staffPassKey: 1 });

const Business = mongoose.model<IBusiness>('Business', BusinessSchema);
export default Business;
