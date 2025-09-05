import Joi from 'joi';
import { baseUserUpdateSchema } from './base.update.schema';
import { VerificationStatus } from '@/types/users/IUsers.type';

export const adminUpdateSchema = baseUserUpdateSchema.keys({
  masterCode: Joi.string().trim().optional(),
  isMaster: Joi.boolean().default(false).optional(),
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
