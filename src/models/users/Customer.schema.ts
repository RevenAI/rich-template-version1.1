import { Schema } from 'mongoose';
import { ICustomer } from '@/types/users/IUsers.type';
import { BookingStatus, PaymentStatus } from '@/types/users/IUsers.type';
import { getMongooseSchemaOptions } from '../services/schemaOptions';
import { UserBaseFields } from '@/models/services/BaseUserFields';

export const CustomerSchema = new Schema<ICustomer>({
  // Embedded base user fields
  ...UserBaseFields,
  
  // Customer profile
  customerProfile: {
    preferences: {
      preferredStaff: [{ type: Schema.Types.ObjectId, ref: 'Staff' }],
      preferredServices: [{ type: String }],
      notificationPreferences: {
        bookingReminders: { type: Boolean, default: true },
        promotions: { type: Boolean, default: true },
        appointmentChanges: { type: Boolean, default: true },
      },
    },
    notes: {
      type: String,
      maxlength: [500, "Notes cannot exceed 500 characters."],
    },
    loyaltyPoints: {
      type: Number,
      default: 0,
    },
    membershipLevel: {
      type: String,
      enum: ['regular', 'premium', 'vip'],
      default: 'regular',
    },
  },
  
  // Booking history
  bookings: [{
    service: { type: Schema.Types.ObjectId, ref: 'Service' },
    staff: { type: Schema.Types.ObjectId, ref: 'Staff' },
    business: { type: Schema.Types.ObjectId, ref: 'Business' },
    dateTime: Date,
    duration: Number,
    status: {
      type: String,
      enum: Object.values(BookingStatus),
      default: BookingStatus.PENDING,
    },
    paymentStatus: {
      type: String,
      enum: Object.values(PaymentStatus),
      default: PaymentStatus.PENDING,
    },
    notes: String,
    cancellationReason: String,
  }],
  
  // Payment methods
  paymentMethods: [{
    type: { type: String, enum: ['credit_card', 'paypal', 'bank_transfer'] },
    details: Schema.Types.Mixed,
    isDefault: Boolean,
  }],
}, { 
  ...getMongooseSchemaOptions<ICustomer>(),
  collection: 'customers',
});

// Indexes
CustomerSchema.index({ verificationToken: 1 });
CustomerSchema.index({ verificationTokenExpires: 1 });
CustomerSchema.index({ email: 1 }, { unique: true });
CustomerSchema.index({ isVerified: 1 });
CustomerSchema.index({ isSuspended: 1 });
CustomerSchema.index({ isBlocked: 1 });
CustomerSchema.index({ isActive: 1 });
CustomerSchema.index({ 'customerProfile.membershipLevel': 1 });
CustomerSchema.index({ 'customerProfile.loyaltyPoints': -1 });
CustomerSchema.index({ business: 1 });
CustomerSchema.index({ role: 1, business: 1 });
CustomerSchema.index({ phone: 1, business: 1 });
CustomerSchema.index({ phone: 1, email: 1 });