import Joi from 'joi';
import { 
  nameSchema,
  textFieldSchema,
  emailSchema,
  phoneSchema,
  addressSchema,
  businessHoursSchema
} from '@/models/validators/auth/common.schema';
import { VerificationStatus } from '@/types/users/IUsers.type';
import { getMessage } from '@/models/validators/validator.helpers';
import { baseUserUpdateSchema } from './base.update.schema';

export const businessProfileUpdateSchema = Joi.object({
  companyName: nameSchema('Company name').optional(),
  businessType: Joi.string()
    .valid('individual', 'company', 'organization')
    .optional()
    .messages({
      'any.only': getMessage('Business type', 'any.only', { valid: ['individual', 'company', 'organization'] })
    }),
  taxId: textFieldSchema('Tax ID', 1, 50).optional(),
  location: nameSchema('Location').optional(),
  contactDetails: Joi.object({
    companyPhone: phoneSchema.optional(),
    companyEmail: emailSchema.optional(),
    companyAddress: addressSchema.optional(),
  }).optional(),
  description: textFieldSchema('Business description', 20, 500).optional(),
  logoUrl: textFieldSchema('Logo URL', 1, 450).optional(),
  verificationDocs: Joi.array()
    .items(textFieldSchema('Verification document URL', 1, 450))
    .optional(),
  serviceCategories: Joi.array()
    .items(textFieldSchema('Service category', 2, 100))
    .min(1)
    .optional()
    .messages({
      'array.min': getMessage('Service categories', 'array.min')
    }),
  businessHours: Joi.object({
    monday: businessHoursSchema,
    tuesday: businessHoursSchema,
    wednesday: businessHoursSchema,
    thursday: businessHoursSchema,
    friday: businessHoursSchema,
    saturday: businessHoursSchema,
    sunday: businessHoursSchema
  }).optional(),
  timeSlotDuration: Joi.number()
    .integer()
    .min(15)
    .max(120)
    .optional()
    .messages({
      'number.min': 'Time slot duration must be at least 15 minutes',
      'number.max': 'Time slot duration cannot exceed 120 minutes'
    }),
  bookingBufferTime: Joi.number()
    .integer()
    .min(0)
    .max(60)
    .optional()
    .messages({
      'number.min': 'Booking buffer time cannot be negative',
      'number.max': 'Booking buffer time cannot exceed 60 minutes'
    }),
  cancellationPolicy: Joi.object({
    noticePeriod: Joi.number()
      .integer()
      .min(1)
      .optional(),
    refundPercentage: Joi.number()
      .integer()
      .min(0)
      .max(100)
      .optional()
  }).optional(),
  paymentSettings: Joi.object({
    acceptedMethods: Joi.array().items(Joi.string()).optional(),
    depositRequired: Joi.boolean().optional(),
    depositPercentage: Joi.number()
      .integer()
      .min(0)
      .max(100)
      .optional()
  }).optional()
}).min(1)
.messages({
  'object.min': 'At least one business profile field must be provided for update'
});

export const businessOwnerUpdateSchema = baseUserUpdateSchema.keys({
  businessProfile: businessProfileUpdateSchema.optional(),
  verificationStatus: Joi.string()
    .valid(...Object.values(VerificationStatus))
    .optional(),
  staffLimit: Joi.number()
    .integer()
    .min(1)
    .optional(),
  subscriptionPlan: Joi.string()
    .valid('free', 'basic', 'premium', 'enterprise')
    .optional(),
  subscriptionExpiry: Joi.date().optional()
}).min(1)
.messages({
  'object.min': 'At least one field must be provided for update'
});
