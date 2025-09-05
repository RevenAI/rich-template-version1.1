import { Schema } from 'mongoose';
import { IStaff } from '@/types/users/IUsers.type';
import { StaffPermission } from '@/types/users/IUsers.type';
import { UserBaseFields } from '@/models/services/BaseUserFields';
import { getMongooseSchemaOptions } from '../services/schemaOptions';

export const StaffSchema = new Schema<IStaff>({
  // Embedded base user fields
  ...UserBaseFields,
  
  // Staff profile
  staffProfile: {
    position: {
      type: String,
      required: [true, "Position is required."],
      maxlength: [100, "Position cannot exceed 100 characters."],
    },
    qualifications: [{
      name: String,
      institution: String,
      year: Number,
    }],
    skills: [{
      type: String,
      maxlength: [100, "Skill name is too long."],
    }],
    workSchedule: {
      monday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      tuesday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      wednesday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      thursday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      friday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      saturday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
      sunday: { start: String, end: String, isWorking: Boolean, isOpen: Boolean },
    },
    breakTimes: [{
      start: String,
      end: String,
      days: [String],
    }],
    timeOff: [{
      startDate: Date,
      endDate: Date,
      reason: String,
      status: { type: String, enum: ['pending', 'approved', 'rejected'] },
    }],
    hourlyRate: {
      type: Number,
    },
    commissionRate: {
      type: Number,
    },
    isAcceptingAppointments: {
      type: Boolean,
      default: true,
    },
  },
  
  // Permissions
  permissions: [{
    type: String,
    enum: Object.values(StaffPermission),
  }],
  
  // Service assignments
  assignedServices: [{
    type: Schema.Types.ObjectId,
    ref: 'Service',
  }],
  assignedLocations: [{
    type: String,
  }],
  
  // Performance metrics
  performanceMetrics: {
    totalAppointments: { type: Number, default: 0 },
    completedAppointments: { type: Number, default: 0 },
    cancellationRate: { type: Number, default: 0 },
    averageRating: { type: Number, default: 0 },
  },
  
  // Reporting structure
  reportsTo: {
    type: Schema.Types.ObjectId,
    ref: 'BusinessOwner',
  },
}, { 
  ...getMongooseSchemaOptions<IStaff>(),
  collection: 'staff',
});

// Indexes
StaffSchema.index({ verificationToken: 1 });
StaffSchema.index({ verificationTokenExpires: 1 });
StaffSchema.index({ email: 1 }, { unique: true });
StaffSchema.index({ isVerified: 1 });
StaffSchema.index({ isSuspended: 1 });
StaffSchema.index({ isBlocked: 1 });
StaffSchema.index({ isActive: 1 });
StaffSchema.index({ 'staffProfile.position': 1 });
StaffSchema.index({ 'staffProfile.isAcceptingAppointments': 1 });
StaffSchema.index({ business: 1 });
StaffSchema.index({ role: 1, business: 1 });
StaffSchema.index({ phone: 1, business: 1 });
StaffSchema.index({ reportsTo: 1 });
StaffSchema.index({ phone: 1, email: 1 });