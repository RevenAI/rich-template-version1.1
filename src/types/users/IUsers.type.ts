import { Document, Types } from 'mongoose';
import { AuthenticatedRequest } from '@/types/express';
import { userRoles } from '@/lib/userRoles';
import { TypeUserId } from '@/utils/helpers/jwt.helper';
import { Gender } from '@/lib/common.lib';
import { ModelName } from '@/types/business/business.type';

export type UserRole = (typeof userRoles)[keyof typeof userRoles];
export type TypeBusinessId = Types.ObjectId

export enum UserType {
  DEFAULT = 'User', // Base user type
  BUSINESS_OWNER = 'BusinessOwner', // Matches schema discriminator name
  CUSTOMER = 'Customer', // Changed from 'Buyer' to match schema
  STAFF = 'Staff' // Added staff type
}

export enum VerificationStatus {
  PENDING = 'pending',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  UNDER_REVIEW = 'under_review'
}

export enum BookingStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show'
}

export enum PaymentStatus {
  PENDING = 'pending',
  PAID = 'paid',
  PARTIALLY_PAID = 'partially_paid',
  REFUNDED = 'refunded',
  FAILED = 'failed'
}

export enum StaffPermission {
  MANAGE_BOOKINGS = 'manage_bookings',
  MANAGE_SERVICES = 'manage_services',
  MANAGE_STAFF = 'manage_staff',
  VIEW_REPORTS = 'view_reports',
  MANAGE_CUSTOMERS = 'manage_customers',
  MANAGE_SETTINGS = 'manage_settings'
}

export interface ContactDetails {
  companyPhone: string;
  companyEmail: string;
  companyAddress: string;
}

export interface BusinessHours {
  start: string;
  end: string;
  isOpen: boolean;
}

export interface TimeOff {
  startDate: Date;
  endDate: Date;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface BusinessProfile {
  companyName: string;
  businessType: 'individual' | 'company' | 'organization';
  taxId?: string;
  location: string;
  contactDetails: ContactDetails;
  description: string;
  logoUrl?: string;
  verificationDocs?: string[];
  serviceCategories: string[]; // Changed from productCategories
  businessHours: {
    monday: BusinessHours;
    tuesday: BusinessHours;
    wednesday: BusinessHours;
    thursday: BusinessHours;
    friday: BusinessHours;
    saturday: BusinessHours;
    sunday: BusinessHours;
  };
  timeSlotDuration: number;
  bookingBufferTime: number;
  cancellationPolicy: {
    noticePeriod: number;
    refundPercentage: number;
  };
  paymentSettings: {
    acceptedMethods: string[];
    depositRequired: boolean;
    depositPercentage: number;
  };
}

export interface CustomerProfile {
  preferences?: {
    preferredStaff?: string[];  //Array of staff IDs
    preferredServices?: string[];
    notificationPreferences?: {
      bookingReminders?: boolean;
      promotions?: boolean;
      appointmentChanges?: boolean;
    };
  };
  notes?: string;
  loyaltyPoints?: number;
  membershipLevel?: 'regular' | 'premium' | 'vip';
} 

export interface StaffProfile {
  position: string;
  qualifications?: Array<{
    name: string;
    institution: string;
    year: number;
  }>;
  skills?: string[];
  workSchedule: {
    monday: BusinessHours;
    tuesday: BusinessHours;
    wednesday: BusinessHours;
    thursday: BusinessHours;
    friday: BusinessHours;
    saturday: BusinessHours;
    sunday: BusinessHours;
  };
  breakTimes?: Array<{
    start: string;
    end: string;
    days: string[];
  }>;
  timeOff?: TimeOff[];
  hourlyRate?: number;
  commissionRate?: number;
  isAcceptingAppointments?: boolean;
}

export interface IUser extends Document {
  _id: TypeUserId;
  firstName: string;
  surname: string;
  middleName?: string;
  email?: string;
  phone?: string;
  password: string;
  dateOfBirth?: Date;
  gender: Gender;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  role: UserRole | UserRole[];
  passkey: string;
  bio: string;
 // business: mongoose.Schema.Types.ObjectId;
  business: TypeBusinessId;
  status?: string;
  isVerified: boolean;
  isSuspended: boolean;
  isBlocked: boolean;
  isActive: boolean;
  lastLogin?: Date;
  verificationToken?: string;
  verificationTokenExpires?: Date | string;
  profilePicture?: string;
  timezone?: string;
  preferredLanguage?: string;
  notificationPreferences?: {
    email: boolean;
    sms: boolean;
    push: boolean;
  };
  createdAt?: Date;
  updatedAt?: Date;

  //latest conversation state for fast meta webhook lookup
   //in WhatsApp
  lastConversationId: string;
  lastConversationExpiresAt: Date;
  lastConversationOrigin: string;
}

export interface IBusinessOwner extends IUser {
  businessProfile: BusinessProfile;
  verificationStatus?: VerificationStatus;
  staffLimit?: number;
  subscriptionPlan?: 'free' | 'basic' | 'premium' | 'enterprise';
  subscriptionExpiry?: Date;
}

export interface IAdmin extends IUser {
    masterCode: string;
    isMaster: boolean;
  //more fields types for admin can be added here
}

export interface ICustomer extends IUser {
  customerProfile: CustomerProfile;
  bookings?: Array<{
    service: string; //Service ID
    staff: string; //Staff ID
    dateTime: Date;
    duration: number;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    notes?: string;
    cancellationReason?: string;
    createdAt?: Date;
  }>;
  paymentMethods?: Array<{
    type: 'credit_card' | 'paypal' | 'bank_transfer';
    details: any;
    isDefault: boolean;
  }>;
}

export interface IStaff extends IUser {
  staffProfile: StaffProfile;
  permissions?: StaffPermission[];
  assignedServices?: string[]; // Array of service IDs
  assignedLocations?: string[];
  performanceMetrics?: {
    totalAppointments?: number;
    completedAppointments?: number;
    cancellationRate?: number;
    averageRating?: number;
  };
  reportsTo?: string; // User ID of manager
}

// Extend AuthenticatedRequest for user context in the request
//export type AuthUser = AuthenticatedRequest['user'] & {
//  role: string | string[];
  // other user properties can be added here as needed
//};

export type AuthUser = {
  _id: Types.ObjectId;
  role: UserRole | UserRole[]; 
  isActive: boolean;
  email?: string;
  isSuspended?: boolean;
  isBlocked?: boolean;
  isMaster?: boolean;
  modelName?: string;
  _authMeta?: {
    modelType: ModelName;
    role: UserRole;
  };
};


