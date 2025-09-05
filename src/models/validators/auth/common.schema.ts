import Joi from 'joi';
import { PHONE_REGEX, DOB_REGEX, getMessage } from '@/models/validators/validator.helpers';
import { formatString, sanitizeString } from '@/utils/helpers/validations.helper';

// Common validation rules
export const emailSchema = Joi.string()
  .email()
  .trim()
  .custom((value, helpers) => {
    try {
      return sanitizeString(formatString(value, 3));
    } catch (err) {
      return helpers.error('string.custom');
    }
  })
  .lowercase()
  .messages({
    'string.base': getMessage('Email', 'string.base'),
    'string.email': getMessage('Email', 'string.pattern.base'),
    'string.empty': getMessage('Email', 'string.empty'),
    'any.required': getMessage('Email', 'any.required'),
    'string.custom': getMessage('Email', 'string.pattern.base'),
  });

export const phoneSchema = Joi.string()
  .pattern(PHONE_REGEX)
  .messages({
    'string.base': getMessage('Phone number', 'string.base'),
    'string.empty': getMessage('Phone number', 'string.empty'),
    'string.pattern.base': getMessage('Phone number', 'string.phone.invalid'),
  })
  .trim();

export const passwordSchema = Joi.string()
  .min(8)
  .max(30)
  .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])/)
  .messages({
    'string.base': getMessage('Password', 'string.base'),
    'string.empty': getMessage('Password', 'string.empty'),
    'string.min': getMessage('Password', 'string.min', { min: 8 }),
    'string.max': getMessage('Password', 'string.max', { max: 30 }),
    'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
    'any.required': getMessage('Password', 'any.required'),
  });

export const nameSchema = (field: string) => Joi.string()
  .trim()
  .custom((value, helpers) => {
    try {
      return sanitizeString(value);
    } catch (err) {
      return helpers.error('string.custom');
    }
  })
  .min(2)
  .max(50)
  .required()
  .messages({
    'string.base': getMessage(field, 'string.base'),
    'string.empty': getMessage(field, 'string.empty'),
    'string.min': getMessage(field, 'string.min', { min: 2 }),
    'string.max': getMessage(field, 'string.max', { max: 50 }),
    'any.required': getMessage(field, 'any.required'),
    'string.custom': getMessage(field, 'string.pattern.base'),
  });

export const passkeySchema = (field: string) => Joi.string()
  .trim()
  .custom((value, helpers) => {
    try {
      return sanitizeString(value);
    } catch (err) {
      return helpers.error('string.custom');
    }
  })
  .max(100)
  .messages({
    'string.base': getMessage(field, 'string.base'),
    'string.max': getMessage(field, 'string.max', { max: 100 }),
    'string.custom': getMessage(field, 'string.pattern.base'),
  });

export const genderSchema = (field: string) => Joi.string()
  .trim()
  .custom((value, helpers) => {
    try {
      return sanitizeString(value);
    } catch (err) {
      return helpers.error('string.custom');
    }
  })
  .max(50)
  .required()
  .messages({
    'string.base': getMessage(field, 'string.base'),
    'string.max': getMessage(field, 'string.max', { max: 50 }),
    'any.required': getMessage(field, 'any.required'),
    'string.custom': getMessage(field, 'string.pattern.base'),
  });

export const textFieldSchema = (field: string, min: number, max: number) => Joi.string()
  .trim()
  .custom((value, helpers) => {
    try {
      return sanitizeString(value);
    } catch (err) {
      return helpers.error('string.custom');
    }
  })
  .min(min)
  .max(max)
  .messages({
    'string.base': getMessage(field, 'string.base'),
    'string.empty': getMessage(field, 'string.empty'),
    'string.min': getMessage(field, 'string.min', { min }),
    'string.max': getMessage(field, 'string.max', { max }),
    'string.custom': getMessage(field, 'string.pattern.base'),
  });

export const addressSchema = Joi.object({
  street: textFieldSchema('Street', 1, 100),
  city: textFieldSchema('City', 1, 50),
  state: textFieldSchema('State', 1, 50),
  postalCode: textFieldSchema('Postal code', 1, 20),
  country: textFieldSchema('Country', 1, 50)
}).messages({
  'object.base': 'Address must be an object'
});

export const notificationPrefsSchema = Joi.object({
  email: Joi.boolean().default(true),
  sms: Joi.boolean().default(true),
  push: Joi.boolean().default(true)
}).messages({
  'object.base': 'Notification preferences must be an object'
});

export const businessHoursSchema = Joi.object({
  start: Joi.string()
    .pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .allow('')
    .messages({
      'string.pattern.base': 'Start time must be in HH:MM format',
    }),

  end: Joi.string()
    .pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .allow('')
    .messages({
      'string.pattern.base': 'End time must be in HH:MM format',
    }),

  isWorking: Joi.boolean(),
  isOpen: Joi.boolean(),
}).messages({
  'object.base': 'Business hours must be an object',
});

export const dateOfBirthSchema = Joi.alternatives()
  .try(
    Joi.string()
      .allow('', null) // allow empty
      .pattern(DOB_REGEX)
      .custom((value, helpers) => {
        if (!value) return value;

        // Normalize separator to "/"
        const normalized = value.replace(/-/g, '/');
        const [dayStr, monthStr, yearStr] = normalized.split('/');
        const day = parseInt(dayStr, 10);
        const month = parseInt(monthStr, 10);
        const year = parseInt(yearStr, 10);

        // Validate actual date
        const date = new Date(year, month - 1, day);
        const isValidDate =
          date.getFullYear() === year &&
          date.getMonth() === month - 1 &&
          date.getDate() === day;

        if (!isValidDate) {
          return helpers.error('date.invalid');
        }

        if (date > new Date()) {
          return helpers.error('date.future');
        }

        //Convert string to Date so Mongoose can store it
        return date;
      }),
    Joi.date().allow(null) // also allow direct Date objects
  )
  .messages({
    'string.base': getMessage('Date of birth', 'string.base'),
    'string.empty': getMessage('Date of birth', 'string.empty'),
    'string.pattern.base': getMessage('Date of birth', 'string.date.format'),
    'date.invalid': getMessage('Date of birth', 'string.date.invalid'),
    'date.future': getMessage('Date of birth', 'string.date.future'),
  })
  .optional();

export const baseUserSchema = Joi.object({
  firstName: nameSchema('First name'),
  surname: nameSchema('Surname'),
  middleName: textFieldSchema('Middle name', 0, 50).optional(),
  email: emailSchema.required(),
  phone: phoneSchema,
  dateOfBirth: dateOfBirthSchema.required(),
  password: passwordSchema.required(),
  address: addressSchema,
  bio: textFieldSchema('Bio', 0, 600).optional(),
  gender: genderSchema('Gender'),
  timezone: Joi.string().default('UTC'),
  preferredLanguage: Joi.string().default('en'),
  notificationPreferences: notificationPrefsSchema.default({
    email: true,
    sms: true,
    push: true
  })
});