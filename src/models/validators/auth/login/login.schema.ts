import Joi from 'joi';
import { 
  getMessage 
} from '@/models/validators/validator.helpers';
import { emailSchema, passwordSchema } from '@/models/validators/auth/common.schema'; 

export const loginSchema = Joi.object({
  email: emailSchema.required().messages({
    'any.required': 'Please enter your email address',
    'string.empty': 'Please enter your email address'
  }),
  password: Joi.string().required().messages({
    'any.required': 'Please enter your password',
    'string.empty': 'Please enter your password'
  }),
  //rememberMe: Joi.boolean().default(false)
}).options({ abortEarly: false });

export const updatePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    'any.required': getMessage('Current password', 'any.required'),
    'string.empty': getMessage('Current password', 'string.empty')
  }),
  newPassword: passwordSchema.required().messages({
    'any.required': getMessage('New password', 'any.required')
  }),
  confirmPassword: Joi.string()
    .valid(Joi.ref('newPassword'))
    .required()
    .messages({
      'any.only': 'Passwords do not match',
      'any.required': 'Please confirm your new password'
    })
}).options({ abortEarly: false });