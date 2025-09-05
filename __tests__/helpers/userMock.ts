import { ModelName } from "@/types/business/business.type";
import { AuthUser, UserRole } from "@/types/users/IUsers.type";
import { toObjectId } from "@/utils/tools/idConverter";
import { Types } from "mongoose";



export const createMockUser = (overrides: Partial<AuthUser> = {}): AuthUser => ({
    _id: new Types.ObjectId(),
    role: 'admin',
    isActive: true,
    _authMeta: {
      modelType: 'User' as ModelName,
      role: 'admin' as UserRole,
    },
    email: 'admin@example.com',
    isSuspended: false,
    isBlocked: false,
    modelName: 'User',
    ...overrides,
  });
  

 export const mockUserInfo: AuthUser = {
  _id: toObjectId('user123'),
  role: [] as UserRole[], // explicitly cast
    isActive: false,
    email: 'test@example.com',
    isSuspended: false,
    isBlocked: false,
    modelName: 'User',
    _authMeta: {
      modelType: 'User',  //adjust to match `ModelName` union
      role: 'admin',      //adjust to match `UserRole` union
    },
  };
  