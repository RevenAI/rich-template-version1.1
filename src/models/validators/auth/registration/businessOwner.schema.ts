import Joi from 'joi';
import {
  nameSchema,
  textFieldSchema,
  emailSchema,
  phoneSchema,
  businessHoursSchema
} from '@/models/validators/auth/common.schema';

import { VerificationStatus } from '@/types/users/IUsers.type';
import { getMessage } from '@/models/validators/validator.helpers';
import { baseUserRegistrationSchema } from '@/models/validators/auth/registration/base.reg.schema';

// Business Profile Schema
export const businessProfileSchema = Joi.object({
  companyName: nameSchema('Company name'),

  businessType: Joi.string()
    .required()
    .valid('individual', 'company', 'organization')
    .messages({
      'any.only': getMessage('Business type', 'any.only', {
        valid: ['individual', 'company', 'organization']
      }),
      'any.required': getMessage('Business type', 'any.required')
    }),

  taxId: textFieldSchema('Tax ID', 1, 50),

  location: nameSchema('Location').optional(),

  contactDetails: Joi.object({
    companyPhone: phoneSchema.required().messages({
      'any.required': getMessage('Company phone', 'any.required')
    }),
    companyEmail: emailSchema.required().messages({
      'any.required': getMessage('Company email', 'any.required')
    }),
    companyAddress: Joi.string().required().messages({
      'any.required': getMessage('Company address', 'any.required')
    })
  }),

  description: textFieldSchema('Business description', 20, 500).optional(),

  logoUrl: textFieldSchema('Logo URL', 1, 450),

  verificationDocs: Joi.array().items(
    textFieldSchema('Verification document URL', 1, 450)
  ),

  serviceCategories: Joi.array().items(
    textFieldSchema('Service category', 2, 100)
  ).optional(),

  businessHours: Joi.object({
    monday: businessHoursSchema,
    tuesday: businessHoursSchema,
    wednesday: businessHoursSchema,
    thursday: businessHoursSchema,
    friday: businessHoursSchema,
    saturday: businessHoursSchema,
    sunday: businessHoursSchema
  })
}).messages({
  'object.base': 'Business profile must be an object'
});

// Final business owner registration schema
export const businessOwnerRegistrationSchema = baseUserRegistrationSchema.keys({
  businessProfile: businessProfileSchema.required(),

  verificationStatus: Joi.string()
    .valid(...Object.values(VerificationStatus))
    .default(VerificationStatus.PENDING)
    .messages({
      'any.only': getMessage('Verification status', 'any.only', {
        valid: Object.values(VerificationStatus)
      })
    }),

  staffLimit: Joi.number()
    .integer()
    .min(1)
    .default(5)
    .messages({
      'number.base': getMessage('Staff limit', 'number.base'),
      'number.min': 'Staff limit must be at least 1'
    }),

  subscriptionPlan: Joi.string()
    .valid('free', 'basic', 'premium', 'enterprise')
    .default('free')
    .messages({
      'any.only': getMessage('Subscription plan', 'any.only', {
        valid: ['free', 'basic', 'premium', 'enterprise']
      })
    }),

  subscriptionExpiry: Joi.date().messages({
    'date.base': 'Subscription expiry must be a valid date'
  })
})
.unknown(true)
.prefs({
  stripUnknown: { objects: true },
  abortEarly: false
});
