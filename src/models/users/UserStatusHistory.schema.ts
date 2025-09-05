import { Schema } from 'mongoose';
import { userStatus } from '@/lib/common.lib';
import crypto from 'crypto';
import { userRolesValues } from '@/lib/userRoles';
import { formatString } from '@/utils/helpers/validations.helper';

export interface IUserStatusHistory {
  userId: Schema.Types.ObjectId;
  userType: string;
  business: Schema.Types.ObjectId;
  actionType: string;
  previousStatus: {
    isSuspended?: boolean;
    isBlocked?: boolean;
    isActive?: boolean;
  };
  newStatus: {
    isSuspended?: boolean;
    isBlocked?: boolean;
    isActive?: boolean;
  };
  effectiveDate: Date;
  expirationDate?: Date;
  restoredDate?: Date;
  userSnapshot: {
    username?: string;
    email?: string;
    fullName?: string;
    role?: string;
   // department?: string;
   // classLevel?: string;
    lastLogin?: Date;
    createdAt?: Date;
  };
  initiatedBy: {
    userId: Schema.Types.ObjectId;
    role: string;
    ipAddress?: string;
    userAgent?: string;
  };
  reason?: string;
  notes?: string;
  supportingDocuments?: Array<{
    name?: string;
    url?: string;
    uploadedAt?: Date;
  }>;
  isReversible?: boolean;
  restoreToken?: string;
  restoreTokenExpires?: Date;
  durationDays?: number;
}

const statusActions = Object.entries(userStatus)
  .filter(([key]) => key !== 'soft')
  .flatMap(([, value]) => Object.values(value));

const reasonActions = statusActions.filter(status => status !== userStatus.forgive.RESTORATION);

const formattedStatusActions = statusActions.map(status => formatString(status, 3));
const formattedReasonActions = reasonActions.map(status => formatString(status, 3));

const userStatusHistorySchema = new Schema<IUserStatusHistory>({
  // Core Reference Fields
  userId: {
    type: Schema.Types.ObjectId,
    required: true,
    index: true
  },
  userType: {
    type: String,
    required: true,
    enum: userRolesValues.map(r => formatString(r, 3)),
    index: true
  },
  business: {
    type: Schema.Types.ObjectId,
    required: true,
    index: true
  },

  // Status Information
  actionType: {
    type: String,
    required: true,
    enum: formattedStatusActions,
    index: true
  },
  previousStatus: {
    isSuspended: Boolean,
    isBlocked: Boolean,
    isActive: Boolean
  },
  newStatus: {
    isSuspended: Boolean,
    isBlocked: Boolean,
    isActive: Boolean
  },

  // Timing Information
  effectiveDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  expirationDate: {
    type: Date,
    required: function(this: IUserStatusHistory & Document) {
      return this.actionType === formatString(userStatus.serious.SUSPENSION, 3);
    }
  },
  restoredDate: Date,

  // User Data Snapshot
  userSnapshot: {
    username: String,
    email: String,
    fullName: String,
    role: String,
   // department: String,
   // classLevel: String,
    lastLogin: Date,
    createdAt: Date
  },

  // Action Metadata
  initiatedBy: {
    userId: {
      type: Schema.Types.ObjectId,
      required: true
    },
    role: {
      type: String,
      required: true
    },
    ipAddress: String,
    userAgent: String
  },

  // Additional Context
  reason: {
    type: String,
    required: function(this: IUserStatusHistory & Document) {
      return formattedReasonActions.includes(this.actionType);
    }
  },
  notes: String,
  supportingDocuments: [{
    name: String,
    url: String,
    uploadedAt: Date
  }],

  // System Fields
  isReversible: {
    type: Boolean,
    default: function(this: IUserStatusHistory & Document) {
      return this.actionType !== userStatus.critical.DELETION;
    }
  },
  restoreToken: String,
  restoreTokenExpires: Date
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
userStatusHistorySchema.index({ userId: 1, actionType: 1 });
userStatusHistorySchema.index({ business: 1, actionType: 1, effectiveDate: -1 });
userStatusHistorySchema.index({ restoreToken: 1 }, { sparse: true });

// Virtual property
userStatusHistorySchema.virtual('durationDays').get(function(this: IUserStatusHistory & Document) {
  if (!this.expirationDate || !this.effectiveDate) return null;
  const diffInMs = this.expirationDate.getTime() - this.effectiveDate.getTime();
  return Math.ceil(diffInMs / (1000 * 60 * 60 * 24));
});

// Pre-save hook
userStatusHistorySchema.pre<IUserStatusHistory & Document>('save', function(next) {
  if ((this as any).isModified('actionType')) {
    if (this.isReversible && !this.restoreToken) {
      this.restoreToken = crypto.randomBytes(32).toString('hex');
      this.restoreTokenExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    }
  }
  next();
});

export default userStatusHistorySchema;