import { baseUserRegistrationSchema } from '@/models/validators/auth/registration/base.reg.schema';
import Joi from 'joi';

// Final business owner registration schema
export const adminRegistrationSchema = baseUserRegistrationSchema.keys({
  masterCode: Joi.string().trim().optional(),
  isMaster: Joi.boolean().default(false).optional(),
   //can add more fields validations for admin if more fields added to mongoosee schema

})
.unknown(true)
.prefs({
  stripUnknown: { objects: true },
  abortEarly: false
});
