import Joi from 'joi';
import { businessHoursSchema } from '@/models/validators/auth/common.schema';
import { StaffPermission } from '@/types/users/IUsers.type';
import { getMessage } from '@/models/validators/validator.helpers';
import { baseUserRegistrationSchema } from '@/models/validators/auth/registration/base.reg.schema';

const qualificationSchema = Joi.object({
  name: Joi.string().messages({
    'string.base': getMessage('Qualification name', 'string.base'),
  }),
  institution: Joi.string().messages({
    'string.base': getMessage('Institution', 'string.base'),
  }),
  year: Joi.number().integer().max(new Date().getFullYear()).messages({
    'number.base': getMessage('Year', 'number.base'),
    'number.integer': 'Year must be a whole number',
    'number.max': 'Year cannot be in the future',
  }),
}).messages({
  'object.base': 'Qualification must be an object',
});

const timeOffSchema = Joi.object({
  startDate: Joi.date().messages({
    'date.base': getMessage('Start date', 'date.base'),
  }),
  endDate: Joi.date().min(Joi.ref('startDate')).messages({
    'date.base': getMessage('End date', 'date.base'),
    'date.min': 'End date cannot be before start date',
  }),
  reason: Joi.string().messages({
    'string.base': getMessage('Reason', 'string.base'),
  }),
  status: Joi.string().valid('pending', 'approved', 'rejected').messages({
    'any.only': 'Status must be one of: pending, approved, rejected',
  }),
}).messages({
  'object.base': 'Time off must be an object',
});

const staffProfileSchema = Joi.object({
  position: Joi.string().required().max(100).messages({
    'string.base': getMessage('Position', 'string.base'),
    'string.max': getMessage('Position', 'string.max', { max: 100 }),
    'any.required': getMessage('Position', 'any.required'),
  }),
  qualifications: Joi.array().items(qualificationSchema).messages({
    'array.base': getMessage('Qualifications', 'array.base'),
  }),
  skills: Joi.array().items(Joi.string().max(100)).messages({
    'array.base': getMessage('Skills', 'array.base'),
    'string.max': getMessage('Skill', 'string.max', { max: 100 }),
  }),
  workSchedule: Joi.object({
    monday: businessHoursSchema,
    tuesday: businessHoursSchema,
    wednesday: businessHoursSchema,
    thursday: businessHoursSchema,
    friday: businessHoursSchema,
    saturday: businessHoursSchema,
    sunday: businessHoursSchema,
  }).messages({
    'object.base': getMessage('Work schedule', 'object.base'),
  }),
  breakTimes: Joi.array().items(
    Joi.object({
      start: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).messages({
        'string.pattern.base': getMessage('Break start time', 'string.pattern.base'),
      }),
      end: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).messages({
        'string.pattern.base': getMessage('Break end time', 'string.pattern.base'),
      }),
      days: Joi.array().items(
        Joi.string().valid(
          'monday', 'tuesday', 'wednesday', 'thursday',
          'friday', 'saturday', 'sunday'
        )
      ),
    })
  ).messages({
    'array.base': getMessage('Break times', 'array.base'),
  }),
  timeOff: Joi.array().items(timeOffSchema).messages({
    'array.base': getMessage('Time off', 'array.base'),
  }),
  hourlyRate: Joi.number().positive().messages({
    'number.base': getMessage('Hourly rate', 'number.base'),
    'number.positive': getMessage('Hourly rate', 'number.positive'),
  }),
  commissionRate: Joi.number().min(0).max(100).messages({
    'number.base': getMessage('Commission rate', 'number.base'),
    'number.min': getMessage('Commission rate', 'number.min'),
    'number.max': getMessage('Commission rate', 'number.max'),
  }),
  isAcceptingAppointments: Joi.boolean().default(true),
}).messages({
  'object.base': getMessage('Staff profile', 'object.base'),
});

export const staffRegistrationSchema = baseUserRegistrationSchema.keys({
  staffProfile: staffProfileSchema.required(),
  permissions: Joi.array().items(
    Joi.string().valid(...Object.values(StaffPermission))
  ).messages({
    'array.base': getMessage('Permissions', 'array.base'),
    'any.only': getMessage('Permission', 'any.only', {
      valid: Object.values(StaffPermission),
    }),
  }),
  assignedServices: Joi.array().items(
    Joi.string().hex().length(24)
  ).messages({
    'array.base': getMessage('Assigned services', 'array.base'),
    'string.hex': getMessage('Service ID', 'string.hex'),
    'string.length': getMessage('Service ID', 'string.length'),
  }),
  assignedLocations: Joi.array().items(Joi.string()).messages({
    'array.base': getMessage('Assigned locations', 'array.base'),
  }),
  performanceMetrics: Joi.object({
    totalAppointments: Joi.number().integer().min(0).default(0).messages({
      'number.base': getMessage('Total appointments', 'number.base'),
      'number.integer': getMessage('Total appointments', 'number.integer'),
      'number.min': getMessage('Total appointments', 'number.min'),
    }),
    completedAppointments: Joi.number().integer().min(0).default(0).messages({
      'number.base': getMessage('Completed appointments', 'number.base'),
      'number.integer': getMessage('Completed appointments', 'number.integer'),
      'number.min': getMessage('Completed appointments', 'number.min'),
    }),
    cancellationRate: Joi.number().min(0).max(100).default(0).messages({
      'number.base': getMessage('Cancellation rate', 'number.base'),
      'number.min': getMessage('Cancellation rate', 'number.min'),
      'number.max': getMessage('Cancellation rate', 'number.max'),
    }),
    averageRating: Joi.number().min(0).max(5).default(0).messages({
      'number.base': getMessage('Average rating', 'number.base'),
      'number.min': getMessage('Average rating', 'number.min'),
      'number.max': getMessage('Average rating', 'number.max'),
    }),
  }).messages({
    'object.base': getMessage('Performance metrics', 'object.base'),
  }),
  reportsTo: Joi.string().hex().length(24).allow(null).messages({
    'string.hex': getMessage('Manager ID', 'string.hex'),
    'string.length': getMessage('Manager ID', 'string.length'),
  }),
}).unknown(true) //Allows unknown during validation
.prefs({
  stripUnknown: { objects: true }, //Removes unknown from output
  abortEarly: false
});