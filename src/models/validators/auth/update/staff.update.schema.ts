import Joi from 'joi';
import { baseUserUpdateSchema } from './base.update.schema';
import { businessHoursSchema } from '@/models/validators/auth/common.schema';
import { StaffPermission } from '@/types/users/IUsers.type';

// Qualification schema
export const qualificationUpdateSchema = Joi.object({
  name: Joi.string().optional(),
  institution: Joi.string().optional(),
  year: Joi.number().integer().min(1900).max(new Date().getFullYear()).optional()
}).min(0)
.messages({
  'object.min': 'At least one qualification field must be provided for update'
});

// Time off schema
export const timeOffUpdateSchema = Joi.object({
  startDate: Joi.date().optional(),
  endDate: Joi.date().min(Joi.ref('startDate')).optional(),
  reason: Joi.string().optional(),
  status: Joi.string().valid('pending', 'approved', 'rejected').optional()
}).min(0)
.messages({
  'object.min': 'At least one time off field must be provided for update'
});

// Staff profile schema
export const staffProfileUpdateSchema = Joi.object({
  position: Joi.string().max(100).optional(),
  qualifications: Joi.array().items(qualificationUpdateSchema).optional(),
  skills: Joi.array().items(Joi.string().max(100)).optional(),
  workSchedule: Joi.object({
    monday: businessHoursSchema,
    tuesday: businessHoursSchema,
    wednesday: businessHoursSchema,
    thursday: businessHoursSchema,
    friday: businessHoursSchema,
    saturday: businessHoursSchema,
    sunday: businessHoursSchema
  }).optional(),
  breakTimes: Joi.array().items(
    Joi.object({
      start: Joi.string()
        .pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
        .optional(),
      end: Joi.string()
        .pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
        .optional(),
      days: Joi.array().items(
        Joi.string().valid(
          'monday',
          'tuesday',
          'wednesday',
          'thursday',
          'friday',
          'saturday',
          'sunday'
        )
      ).optional()
    })
  ).optional(),
  timeOff: Joi.array().items(timeOffUpdateSchema).optional(),
  hourlyRate: Joi.number().positive().optional(),
  commissionRate: Joi.number().min(0).max(100).optional(),
  isAcceptingAppointments: Joi.boolean().optional()
}).min(0)
.messages({
  'object.min': 'At least one staff profile field must be provided for update'
});

// Staff update schema (extends base user schema)
export const staffUpdateSchema = baseUserUpdateSchema.keys({
  staffProfile: staffProfileUpdateSchema.optional(),
  permissions: Joi.array().items(Joi.string().valid(...Object.values(StaffPermission))).optional(),
  assignedServices: Joi.array().items(Joi.string().hex().length(24)).optional(),
  assignedLocations: Joi.array().items(Joi.string()).optional(),
  performanceMetrics: Joi.object({
    totalAppointments: Joi.number().integer().min(0).optional(),
    completedAppointments: Joi.number().integer().min(0).optional(),
    cancellationRate: Joi.number().min(0).max(100).optional(),
    averageRating: Joi.number().min(0).max(5).optional()
  }).optional(),
  reportsTo: Joi.string().hex().length(24).allow(null).optional()
}).min(0)
.messages({
  'object.min': 'At least one field must be provided for update'
});
