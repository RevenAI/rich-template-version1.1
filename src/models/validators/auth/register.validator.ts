/* import Joi from 'joi';
import { UserRole } from '@/types/users/IUsers.type';
import { getMessage } from '@/models/validators/validator.helpers';
import { formatString, sanitizeString } from '@/utils/helpers/validations.helper';

// Common validation rules
const email = Joi.string()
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
  'string.email': getMessage('Email', 'string.pattern.base'),
  'any.required': getMessage('Email', 'any.required'),
  'string.custom': getMessage('Email', 'any.invalid'), 
});

const phone = Joi.string()
  .pattern(/^\+?[1-9]\d{9,14}$/)
  .messages({
    'string.pattern.base': getMessage('Phone number', 'string.pattern.base', {
      note: 'It should be in international format (e.g., +2348123456789)'
    })
    .trim(),
  });
 const password =  Joi.string()
 .min(8)
 .max(30)
 .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])/)
 .message(
   'Password must be 8–30 characters long, include at least one uppercase letter, one lowercase letter, one number, and one special character.'
 )
 .required()
 .messages({
   'string.empty': getMessage('Password', 'string.empty'),
   'string.pattern.base': getMessage('Password', 'string.pattern.base'),
   'string.min': getMessage('Password', 'string.min', { min: 8 }),
   'string.max': getMessage('Password', 'string.max', { max: 30 }),
   'any.required': getMessage('Password', 'any.required'),
 });

const name = (field: string) => Joi.string()
  .trim()
  .custom((value, helpers) => {
    try {
      return sanitizeString(value)
    } catch (err) {
      return helpers.error('string.custom');
    }
  })
  .min(2)
  .max(50)
  .required()
  .messages({
    'string.min': getMessage(field, 'string.min', { min: 2 }),
    'string.max': getMessage(field, 'string.max', { max: 50 }),
    'any.required': getMessage(field, 'any.required'),
    'string.custom': getMessage('Email', 'any.invalid'), 
  });

const textField = (field: string, min: number, max: number) => Joi.string()
  .trim()
  .custom((value, helpers) => {
    try {
      return sanitizeString(value)
    } catch (err) {
      return helpers.error('string.custom');
    }
  })
  .min(min)
  .max(max)
  .messages({
    'string.min': getMessage(field, 'string.min', { min }),
    'string.max': getMessage(field, 'string.max', { max }),
    'string.custom': getMessage('Email', 'any.invalid'),
  });

// Business Owner validations
const businessProfile = Joi.object({
  companyName: name('Company name'),
  location: name('Location'),
  contactDetails: Joi.object({
    companyPhone: phone.required()
      .messages({ 'any.required': getMessage('Company phone', 'any.required') }),
    companyEmail: email,
    companyAddress: textField('Company address', 10, 200)
      .required()
      .messages({ 'any.required': getMessage('Company address', 'any.required') }),
  }).required(),
  description: textField('Business description', 20, 500)
    .required()
    .messages({ 'any.required': getMessage('Business description', 'any.required') }),
  logoUrl: textField('Logo URL', 1, 450),
  verificationDocs: Joi.array()
    .items(textField('Verification document URL', 1, 450)),
  productCategories: Joi.array()
    .items(textField('Product category', 2, 100))
    .min(1)
    .required()
    .messages({
      'array.min': getMessage('Product categories', 'array.min'),
      'any.required': getMessage('Product categories', 'any.required'),
    }),
});

// International Buyer validations
const buyerProfile = Joi.object({
  companyInformation: textField('Company information', 2, 200),
  location: name('Location'),
  productInterests: Joi.array()
    .items(textField('Product interest', 2, 100))
    .min(1)
    .required()
    .messages({
      'array.min': getMessage('Product interests', 'array.min'),
      'any.required': getMessage('Product interests', 'any.required'),
    }),
  countriesOfInterest: Joi.array()
    .items(textField('Country of interest', 2, 100))
    .min(1)
    .required()
    .messages({
      'array.min': getMessage('Countries of interest', 'array.min'),
      'any.required': getMessage('Countries of interest', 'any.required'),
    }),
});

//user basics validation
export const validateRegistration = (data: any) => {
  const baseSchema = Joi.object({
    firstName: name('First name'),
    surname: name('Surname'),
    middleName: textField('Middle name', 2, 50),
    email,
    phone,
    password,
    role: Joi.string()
      .lowercase()
      .valid(...Object.values(UserRole))
      .required()
      .messages({
       'any.only': getMessage('Role', 'any.only', { valid: Object.values(UserRole) }),
        'any.required': getMessage('Role', 'any.required'),
      }),
  });

  const schema = baseSchema.when(Joi.object({ role: Joi.valid(UserRole.SELLER) }).unknown(), {
    then: baseSchema.append({ businessProfile }),
    otherwise: baseSchema.append({ buyerProfile }),
  });

  //this aply validation of the schema values wit options.
  return schema.validate(data, { 
    abortEarly: false,
    allowUnknown: false,
    stripUnknown: true
  });
}; */