import Joi from 'joi';
import { BookingStatus, PaymentStatus } from '@/types/users/IUsers.type';
import { getMessage } from '@/models/validators/validator.helpers';
import {
  textFieldSchema
} from '@/models/validators/auth/common.schema';
import { baseUserRegistrationSchema } from '@/models/validators/auth/registration/base.reg.schema';

// Preferences schema
const preferenceSchema = Joi.object({
  preferredStaff: Joi.array().items(
    Joi.string().hex().length(24).messages({
      'string.hex': getMessage('Staff ID', 'string.hex'),
      'string.length': getMessage('Staff ID', 'string.length', { length: 24 })
    })
  ).messages({
    'array.base': getMessage('Preferred staff', 'array.base')
  }),
  preferredServices: Joi.array().items(Joi.string()).messages({
    'array.base': getMessage('Preferred services', 'array.base')
  }),
  notificationPreferences: Joi.object({
    bookingReminders: Joi.boolean().default(true),
    promotions: Joi.boolean().default(true),
    appointmentChanges: Joi.boolean().default(true)
  }).messages({
    'object.base': getMessage('Notification preferences', 'object.base')
  })
}).messages({
  'object.base': getMessage('Preferences', 'object.base')
});

// Booking schema
const bookingSchema = Joi.object({
  service: Joi.string().hex().length(24).messages({
    'string.hex': getMessage('Service ID', 'string.hex'),
    'string.length': getMessage('Service ID', 'string.length', { length: 24 })
  }),
  staff: Joi.string().hex().length(24).messages({
    'string.hex': getMessage('Staff ID', 'string.hex'),
    'string.length': getMessage('Staff ID', 'string.length', { length: 24 })
  }),
  business: Joi.string().hex().length(24).messages({
    'string.hex': getMessage('Business ID', 'string.hex'),
    'string.length': getMessage('Business ID', 'string.length', { length: 24 })
  }),
  dateTime: Joi.date().messages({
    'date.base': getMessage('Booking date/time', 'date.base')
  }),
  duration: Joi.number().integer().positive().messages({
    'number.base': getMessage('Duration', 'number.base'),
    'number.integer': getMessage('Duration', 'number.integer'),
    'number.positive': getMessage('Duration', 'number.positive')
  }),
  status: Joi.string().valid(...Object.values(BookingStatus)).messages({
    'any.only': getMessage('Booking status', 'any.only', { valid: Object.values(BookingStatus) })
  }),
  paymentStatus: Joi.string().valid(...Object.values(PaymentStatus)).messages({
    'any.only': getMessage('Payment status', 'any.only', { valid: Object.values(PaymentStatus) })
  }),
  notes: Joi.string().allow('', null),
  cancellationReason: Joi.string().allow('', null).optional().default('N/A')
}).messages({
  'object.base': getMessage('Booking', 'object.base')
});

// Payment method schema
const paymentMethodSchema = Joi.object({
  type: Joi.string().valid('credit_card', 'paypal', 'bank_transfer').messages({
    'any.only': getMessage('Payment method', 'any.only', {
      valid: ['credit_card', 'paypal', 'bank_transfer']
    })
  }),
  details: Joi.object().messages({
    'object.base': getMessage('Payment details', 'object.base')
  }),
  isDefault: Joi.boolean()
}).messages({
  'object.base': getMessage('Payment method', 'object.base')
});

// Customer profile schema
const customerProfileSchema = Joi.object({
  preferences: preferenceSchema,
  notes: textFieldSchema('Notes', 0, 500),
  loyaltyPoints: Joi.number().integer().min(0).default(0).messages({
    'number.base': getMessage('Loyalty points', 'number.base'),
    'number.integer': getMessage('Loyalty points', 'number.integer'),
    'number.min': getMessage('Loyalty points', 'number.min', { min: 0 })
  }),
  membershipLevel: Joi.string().valid('regular', 'premium', 'vip').default('regular').messages({
    'any.only': getMessage('Membership level', 'any.only', {
      valid: ['regular', 'premium', 'vip']
    })
  })
}).messages({
  'object.base': getMessage('Customer profile', 'object.base')
});

// Final registration schema
export const customerRegistrationSchema = baseUserRegistrationSchema.keys({
  customerProfile: customerProfileSchema,
  bookings: Joi.array().items(bookingSchema).messages({
    'array.base': getMessage('Bookings', 'array.base')
  }),
  paymentMethods: Joi.array().items(paymentMethodSchema).messages({
    'array.base': getMessage('Payment methods', 'array.base')
  })
})
.unknown(true)
.prefs({
  stripUnknown: { objects: true },
  abortEarly: false
});
