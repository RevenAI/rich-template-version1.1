import { Types, Connection } from 'mongoose';
import { Socket } from 'net';
import { MulterFile } from '@/types/config/files/MulterFile.type'; 
import { BusinessContext, ModelName } from '@/types/business/business.type';
import { Request } from 'express';
import CaslAuthorizationService from '@/services/CASL/authorization.service';
import { SystemAbility } from '@/services/CASL/authCaslData';
import { AuthUser, UserRole } from '@/types/users/IUsers.type';

declare global {
  namespace Express {
    interface Request {
      user?: {
        _id: Types.ObjectId;
        role: UserRole;
        isActive: boolean;
        email?: string;
        isSuspended?: boolean;
        isMaster?: boolean;
        isBlocked?: boolean;
        modelName?: string;
        _authMeta: {
          modelType: ModelName,
          role: UserRole,
        }
      };
      socket?: Socket;
      rateLimit?: {
        limit: number;
        remaining: number;
        reset: number;
      };
      file?: MulterFile;
      files?: {
        [fieldname: string]: MulterFile[];
      };
      businessContext?: BusinessContext;
      businessDb?: Connection;
      ability?: SystemAbility;
      abilityService?: CaslAuthorizationService;
    }
  }
}

// For routes that definitely have a user (after authentication)
export interface AuthenticatedRequest extends Request {
  user: AuthUser;
 // ability: SystemAbility;
 // abilityService: CaslAuthorizationService;
}
