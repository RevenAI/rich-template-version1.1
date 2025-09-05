/* import Joi from 'joi';
import { 
  UserRole,
  VerificationStatus,
  StaffPermission,
  BookingStatus,
  PaymentStatus 
} from '@/types/users/IUsers.type';
import { getMessage } from '@/models/validators/validator.helpers';
import { formatString, sanitizeString } from '@/utils/helpers/validations.helper';
import { userRoles } from '@/lib/userRoles';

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
  })
  .trim();

const password = Joi.string()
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
      return sanitizeString(value);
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
    'string.custom': getMessage(field, 'any.invalid'), 
  });

const textField = (field: string, min: number, max: number) => Joi.string()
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
    'string.min': getMessage(field, 'string.min', { min }),
    'string.max': getMessage(field, 'string.max', { max }),
    'string.custom': getMessage(field, 'any.invalid'),
  });

const addressSchema = Joi.object({
  street: textField('Street', 1, 100),
  city: textField('City', 1, 50),
  state: textField('State', 1, 50),
  postalCode: textField('Postal code', 1, 20),
  country: textField('Country', 1, 50)
});

const notificationPrefsSchema = Joi.object({
  email: Joi.boolean().default(true),
  sms: Joi.boolean().default(true),
  push: Joi.boolean().default(true)
});

// Business Owner specific validations
const businessHoursSchema = Joi.object({
  start: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/),
  end: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/),
  isOpen: Joi.boolean()
});

const contactDetailsSchema = Joi.object({
  companyPhone: phone.required()
    .messages({ 'any.required': getMessage('Company phone', 'any.required') }),
  companyEmail: email,
  companyAddress: textField('Company address', 10, 200)
    .required()
    .messages({ 'any.required': getMessage('Company address', 'any.required') })
});

const businessProfile = Joi.object({
  companyName: name('Company name'),
  businessType: Joi.string()
    .required()
    .valid('individual', 'company', 'organization')
    .messages({
      'any.only': getMessage('Business type', 'any.only'),
      'any.required': getMessage('Business type', 'any.required')
    }),
  taxId: textField('Tax ID', 1, 50),
  location: name('Location'),
  contactDetails: contactDetailsSchema,
  description: textField('Business description', 20, 500)
    .required()
    .messages({ 'any.required': getMessage('Business description', 'any.required') }),
  logoUrl: textField('Logo URL', 1, 450),
  verificationDocs: Joi.array()
    .items(textField('Verification document URL', 1, 450)),
  serviceCategories: Joi.array()
    .items(textField('Service category', 2, 100))
    .min(1)
    .required()
    .messages({
      'array.min': getMessage('Service categories', 'array.min'),
      'any.required': getMessage('Service categories', 'any.required'),
    }),
  businessHours: Joi.object({
    monday: businessHoursSchema,
    tuesday: businessHoursSchema,
    wednesday: businessHoursSchema,
    thursday: businessHoursSchema,
    friday: businessHoursSchema,
    saturday: businessHoursSchema,
    sunday: businessHoursSchema
  }),
  timeSlotDuration: Joi.number()
    .integer()
    .min(15)
    .max(120)
    .default(30),
  bookingBufferTime: Joi.number()
    .integer()
    .min(0)
    .max(60)
    .default(15),
  cancellationPolicy: Joi.object({
    noticePeriod: Joi.number()
      .integer()
      .min(1)
      .default(24),
    refundPercentage: Joi.number()
      .integer()
      .min(0)
      .max(100)
      .default(50)
  }),
  paymentSettings: Joi.object({
    acceptedMethods: Joi.array().items(Joi.string()),
    depositRequired: Joi.boolean().default(false),
    depositPercentage: Joi.number()
      .integer()
      .min(0)
      .max(100)
      .default(20)
  })
});

// Customer specific validations
const preferenceSchema = Joi.object({
  preferredStaff: Joi.array().items(Joi.string().hex().length(24)),
  preferredServices: Joi.array().items(Joi.string()),
  notificationPreferences: Joi.object({
    bookingReminders: Joi.boolean().default(true),
    promotions: Joi.boolean().default(true),
    appointmentChanges: Joi.boolean().default(true)
  })
});

const bookingSchema = Joi.object({
  service: Joi.string().hex().length(24),
  staff: Joi.string().hex().length(24),
  dateTime: Joi.date(),
  duration: Joi.number().integer().positive(),
  status: Joi.string().valid(...Object.values(BookingStatus)),
  paymentStatus: Joi.string().valid(...Object.values(PaymentStatus)),
  notes: Joi.string().allow('', null),
  cancellationReason: Joi.string().allow('', null)
});

const paymentMethodSchema = Joi.object({
  type: Joi.string().valid('credit_card', 'paypal', 'bank_transfer'),
  details: Joi.object(),
  isDefault: Joi.boolean()
});

const customerProfile = Joi.object({
  preferences: preferenceSchema,
  notes: Joi.string().max(500).allow('', null),
  loyaltyPoints: Joi.number().integer().min(0).default(0),
  membershipLevel: Joi.string().valid('regular', 'premium', 'vip').default('regular')
});

// Staff specific validations
const qualificationSchema = Joi.object({
  name: Joi.string().required(),
  institution: Joi.string().required(),
  year: Joi.number().integer().min(1900).max(new Date().getFullYear())
});

const timeOffSchema = Joi.object({
  startDate: Joi.date().required(),
  endDate: Joi.date().min(Joi.ref('startDate')).required(),
  reason: Joi.string().required(),
  status: Joi.string().valid('pending', 'approved', 'rejected')
});

const staffProfile = Joi.object({
  position: Joi.string().required().max(100),
  qualifications: Joi.array().items(qualificationSchema),
  skills: Joi.array().items(Joi.string().max(100)),
  workSchedule: Joi.object({
    monday: businessHoursSchema,
    tuesday: businessHoursSchema,
    wednesday: businessHoursSchema,
    thursday: businessHoursSchema,
    friday: businessHoursSchema,
    saturday: businessHoursSchema,
    sunday: businessHoursSchema
  }),
  breakTimes: Joi.array().items(Joi.object({
    start: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/),
    end: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/),
    days: Joi.array().items(Joi.string().valid('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'))
  })),
  timeOff: Joi.array().items(timeOffSchema),
  hourlyRate: Joi.number().positive(),
  commissionRate: Joi.number().min(0).max(100),
  isAcceptingAppointments: Joi.boolean().default(true)
});

// Base user validation
export const validateRegistration = (data: any) => {
  const baseSchema = Joi.object({
    firstName: name('First name'),
    surname: name('Surname'),
    middleName: textField('Middle name', 2, 50),
    email,
    phone,
    password,
    role: Joi.array()
      .items(Joi.string().valid(...Object.values(userRoles)))
      .required()
      .messages({
        'any.only': getMessage('Role', 'any.only', { valid: Object.values(userRoles) }),
        'any.required': getMessage('Role', 'any.required'),
      }),
    address: addressSchema,
    bio: textField('Bio', 0, 600),
    profilePicture: textField('Profile picture URL', 0, 450),
    timezone: Joi.string().default('UTC'),
    preferredLanguage: Joi.string().default('en'),
    notificationPreferences: notificationPrefsSchema
  });

  const schema = baseSchema
    .when(Joi.object({ role: Joi.array().items(Joi.string().valid(userRoles.BUSINESS_OWNER)) }).unknown(), {
      then: baseSchema.append({ 
        businessProfile: businessProfile.required(),
        verificationStatus: Joi.string()
          .valid(...Object.values(VerificationStatus))
          .default(VerificationStatus.PENDING),
        staffLimit: Joi.number().integer().min(1).default(5),
        subscriptionPlan: Joi.string()
          .valid('free', 'basic', 'premium', 'enterprise')
          .default('free'),
        subscriptionExpiry: Joi.date()
      })
    })
    .when(Joi.object({ role: Joi.array().items(Joi.string().valid(userRoles.CUSTOMER)) }).unknown(), {
      then: baseSchema.append({
        customerProfile: customerProfile,
        bookings: Joi.array().items(bookingSchema),
        paymentMethods: Joi.array().items(paymentMethodSchema)
      })
    })
    .when(Joi.object({ role: Joi.array().items(Joi.string().valid(userRoles.STAFF)) }).unknown(), {
      then: baseSchema.append({
        staffProfile: staffProfile.required(),
        permissions: Joi.array().items(Joi.string().valid(...Object.values(StaffPermission))),
        assignedServices: Joi.array().items(Joi.string().hex().length(24)),
        assignedLocations: Joi.array().items(Joi.string()),
        performanceMetrics: Joi.object({
          totalAppointments: Joi.number().integer().min(0).default(0),
          completedAppointments: Joi.number().integer().min(0).default(0),
          cancellationRate: Joi.number().min(0).max(100).default(0),
          averageRating: Joi.number().min(0).max(5).default(0)
        }),
        reportsTo: Joi.string().hex().length(24).allow(null)
      })
    });

  return schema.validate(data, { 
    abortEarly: false,
    allowUnknown: false,
    stripUnknown: true
  });
}; */