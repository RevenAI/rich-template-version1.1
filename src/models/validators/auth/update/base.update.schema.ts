import Joi from 'joi';
import { 
  emailSchema, 
  phoneSchema, 
  passwordSchema, 
  nameSchema, 
  textFieldSchema, 
  notificationPrefsSchema, 
  passkeySchema,
  genderSchema,
  addressSchema,
  dateOfBirthSchema
} from '@/models/validators/auth/common.schema';

export const baseUserUpdateSchema = Joi.object({
  firstName: nameSchema('First name').optional(),
  surname: nameSchema('Surname').optional(),
  middleName: textFieldSchema('Middle name', 2, 50).optional(),
  dateOfBirth: dateOfBirthSchema.optional(),
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  password: passwordSchema.optional(),
  address: addressSchema.optional(),
  gender: genderSchema('Gender').optional(),
  passkey: passkeySchema('Passkey').optional(),
  bio: textFieldSchema('Bio', 0, 600).optional(),
  timezone: Joi.string().default('UTC').optional(),
  preferredLanguage: Joi.string().default('en').optional(),
  notificationPreferences: notificationPrefsSchema.default({
    email: true,
    sms: true,
    push: true
  }).optional()
}).options({
  abortEarly: false,
  stripUnknown: true
}).messages({
  'object.base': 'User data must be an object',
  'any.required': '{{#label}} is required'
});