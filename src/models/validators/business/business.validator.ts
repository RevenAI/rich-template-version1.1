import { formatString, sanitizeString } from '@/utils/helpers/validations.helper';
import Joi from 'joi';
import { getMessage, validatePhoneNumber } from '@/models/validators/validator.helpers';

// Email validation helper
const validateEmail = (value: string, helpers: Joi.CustomHelpers) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(value)) {
    return helpers.error('string.email.custom');
  }
  return value.toLowerCase().trim();
};

//create schema
const businessRegistrationSchema = Joi.object({
  name: Joi.string()
    .required()
    .max(100)
    .trim()
    .custom((value, helpers) => {
      const formatted = sanitizeString(formatString(value, 1));
      if (!formatted) {
        return helpers.error('string.empty');
      }
      return formatted;
    }, 'Name formatting')
    .messages({
      'string.empty': getMessage('Business name', 'string.empty'),
      'string.max': getMessage('Business name', 'string.max', { max: 100 }),
      'any.required': getMessage('Business name', 'any.required'),
    }),

 email: Joi.string()
  .optional()
  .trim()
  .custom(validateEmail, 'Email validation')
  .messages({
    'string.email.custom': 'Please provide a valid email address (e.g., you@example.com)',
    'string.empty': getMessage('Email', 'string.empty'),
  }),

  phone: Joi.string()
    .required()
    .trim()
    .custom((value, helpers) => {
      if (!validatePhoneNumber(value)) {
        return helpers.error('string.phone.invalid');
      }
      return value;
    }, 'Phone validation')
    .messages({
      'string.phone.invalid': getMessage('Phone number', 'string.phone.invalid'),
      'any.required': getMessage('Phone number', 'any.required'),
    }),

//  slug: Joi.string()
//    .required()
//    .trim()
//    .lowercase()
//    .pattern(/^[a-z0-9-]+$/)
//    .max(300)
//    .custom((value, helpers) => {
//      const formatted = sanitizeString(formatString(value, 3));
//      if (!formatted) {
//        return helpers.error('string.empty');
//      }
//      return formatted;
//    }, 'Slug formatting')
//    .messages({
//      'string.pattern.base': getMessage('Slug', 'string.pattern.base'),
//      'string.max': getMessage('Slug', 'string.max', { max: 30 }),
//      'any.required': getMessage('Slug', 'any.required'),
//      'string.empty': getMessage('Slug', 'string.empty'),
//    }),
});

//update schema
const businessUpdateSchema = Joi.object({
  name: Joi.string()
    .optional()
    .max(100)
    .trim()
    .custom((value, helpers) => {
      const formatted = sanitizeString(formatString(value, 1));
      if (!formatted) {
        return helpers.error('string.empty');
      }
      return formatted;
    }, 'Name formatting')
    .messages({
      'string.empty': getMessage('Business name', 'string.empty'),
      'string.max': getMessage('Business name', 'string.max', { max: 100 }),
    }),

  email: Joi.string()
    .optional()
    .trim()
    .custom(validateEmail, 'Email validation')
    .messages({
      'string.email': getMessage('Email', 'string.email'),
      'string.empty': getMessage('Email', 'string.empty'),
    }),

  phone: Joi.string()
    .optional()
    .trim()
    .custom((value, helpers) => {
      if (!validatePhoneNumber(value)) {
        return helpers.error('string.phone.invalid');
      }
      return value;
    }, 'Phone validation')
    .messages({
      'string.phone.invalid': getMessage('Phone number', 'string.phone.invalid'),
    }),

 // slug: Joi.string()
 //   .optional()
 //   .trim()
 //   .lowercase()
 //   .pattern(/^[a-z0-9-]+$/)
 //   .max(30)
 //   .custom((value, helpers) => {
 //     const formatted = sanitizeString(formatString(value, 3));
 //     if (!formatted) {
 //       return helpers.error('string.empty');
 //     }
 //     return formatted;
 //   }, 'Slug formatting')
 //   .messages({
 //     'string.pattern.base': getMessage('Slug', 'string.pattern.base'),
 //     'string.max': getMessage('Slug', 'string.max', { max: 30 }),
 //     'string.empty': getMessage('Slug', 'string.empty'),
 //   }),

  website: Joi.string()
    .optional()
    .uri()
    .trim()
    .max(100)
    .messages({
      'string.uri': getMessage('Website', 'string.uri'),
      'string.max': getMessage('Website', 'string.max', { max: 100 }),
    }),

  description: Joi.string()
    .optional()
    .max(500)
    .trim()
    .messages({
      'string.max': getMessage('Description', 'string.max', { max: 500 }),
    }),

  isActive: Joi.boolean()
    .optional()
    .messages({
      'boolean.base': getMessage('Active status', 'boolean.base'),
    }),

  metadata: Joi.object()
    .optional()
    .unknown(true)
    .messages({
      'object.base': getMessage('Metadata', 'object.base'),
    }),
}).min(1).messages({
  'object.min': 'At least one field must be provided for update',
});

export { 
    businessRegistrationSchema,
    businessUpdateSchema
};
