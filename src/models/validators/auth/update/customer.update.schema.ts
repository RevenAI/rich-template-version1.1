import Joi from 'joi';
import { baseUserUpdateSchema } from './base.update.schema';
import { textFieldSchema } from '@/models/validators/auth/common.schema';
import { BookingStatus, PaymentStatus } from '@/types/users/IUsers.type';

export const preferenceUpdateSchema = Joi.object({
  preferredStaff: Joi.array().items(Joi.string().hex().length(24)).optional(),
  preferredServices: Joi.array().items(Joi.string()).optional(),
  notificationPreferences: Joi.object({
    bookingReminders: Joi.boolean().optional(),
    promotions: Joi.boolean().optional(),
    appointmentChanges: Joi.boolean().optional()
  }).optional()
}).min(0)
.messages({
  'object.min': 'At least one preference field must be provided for update'
});

export const bookingUpdateSchema = Joi.object({
  service: Joi.string().hex().length(24).optional(),
  staff: Joi.string().hex().length(24).optional(),
  dateTime: Joi.date().optional(),
  duration: Joi.number().integer().positive().optional(),
  status: Joi.string().valid(...Object.values(BookingStatus)).optional(),
  paymentStatus: Joi.string().valid(...Object.values(PaymentStatus)).optional(),
  notes: Joi.string().allow('', null).optional(),
  cancellationReason: Joi.string().allow('', null).optional()
}).min(0)
.messages({
  'object.min': 'At least one booking field must be provided for update'
});

export const paymentMethodUpdateSchema = Joi.object({
  type: Joi.string().valid('credit_card', 'paypal', 'bank_transfer').optional(),
  details: Joi.object().optional(),
  isDefault: Joi.boolean().optional()
}).min(0)
.messages({
  'object.min': 'At least one payment method field must be provided for update'
});

export const customerProfileUpdateSchema = Joi.object({
  preferences: preferenceUpdateSchema.optional(),
  notes: textFieldSchema('Notes', 0, 500).optional(),
  loyaltyPoints: Joi.number().integer().min(0).optional(),
  membershipLevel: Joi.string().valid('regular', 'premium', 'vip').optional()
}).min(0)
.messages({
  'object.min': 'At least one profile field must be provided for update'
});

export const customerUpdateSchema = baseUserUpdateSchema.keys({
  customerProfile: customerProfileUpdateSchema.optional(),
  bookings: Joi.array().items(bookingUpdateSchema).optional(),
  paymentMethods: Joi.array().items(paymentMethodUpdateSchema).optional()
}).min(0)
.messages({
  'object.min': 'At least one field must be provided for update'
});
