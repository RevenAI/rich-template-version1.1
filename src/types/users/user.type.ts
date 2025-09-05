import { Actions, Subjects } from '@/services/CASL/authCaslData';
import { Request } from 'express';
import { ClientSession, Types } from 'mongoose';
import { UserRole } from '@/types/users/IUsers.type';

 export interface UserSnapshot {
    id?: Types.ObjectId;
    username: string;
    email: string;
    fullName: string;
    role: string;
   // department?: string;
   // classLevels?: string;
    lastActivity?: Date;
    accountCreated?: Date;
    systemInfo: {
      status: {
        isSuspended: boolean;
        isBlocked: boolean;
      };
      lastUpdated: Date;
    };  
    updatedAt?: Date;
    [key: string]: any;
  }
  

export interface UserStatus {
  isSuspended?: boolean;
  isBlocked?: boolean;
  isActive?: boolean;
}

export interface ActionInitiator {
  userId: string;
  role: string | string[];
  ipAddress: string;
  userAgent: string;
}

export interface StatusChangeParams {
  userId: string;
  userType: string;
  actionType: string;
  req: Request;
  previousStatus?: UserStatus;
  userSnapshot?: UserSnapshot;
  reason?: string;
  notes?: string;
  effectiveDate?: Date;
  expirationDate?: Date;
  supportingDocuments?: any[];
}

export interface UserStatusParams {
    userID: string;
    businessId: string; 
    UserModel: any; 
    isSuspended?: boolean;
    isBlocked?: boolean;
    resetStatus?: boolean;
    session: ClientSession;
    userType?: string;
    req: Request; 
    reason?: string;
  }

  //for casl authorization (@ services/global/authRequest.global.ts)
  export interface AuthorizeRequestOptions {
    requiredRoles: UserRole[];
    action: Actions;
    subject?: Subjects;
    subjectInstance?: any;
    context?: any;
    checkStatus?: boolean;
    secondaryResources?: UserRole[];
  }
  