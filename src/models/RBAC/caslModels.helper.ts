import { Request } from 'express';
import { getBusinessModels } from '@/models/BusinessModels.model';
import { ModelNames } from '@/models/dbModels';
import { mongooseModel, mongooseObjectId } from '@/types/schema/mongoose';
import { IRole } from '@/models/RBAC/Role.schema';
import { IUserPermission } from '@/models/RBAC/UserPermission.schema';

/**
 * Get strongly typed Role and UserPermission models from business context.
 * Falls back to cache-aware business model loader.
 *
 * @param req - Express Request with businessDb attached
 * @returns Object containing Mongoose models and business object ID
 *
 * @example
 * const { models, businessObjId } = await getRoleAndUserPermModels(req);
 * const roles = await models.Role.find({ business: businessObjId });
 * const userPermissions = await models.UserPermission.find({ business: businessObjId });
 */
const getRoleAndUserPermModels = async (
  req: Request
): Promise<{
  models: {
    Role: mongooseModel<IRole>;
    UserPermission: mongooseModel<IUserPermission>;
  };
  businessObjId: mongooseObjectId;
}> => {
  const result = await getBusinessModels(
    req,
    [ModelNames.ROLE, ModelNames.USER_PERMISSION]
  );

  const modelsRecord = result.models as Record<string, mongooseModel<any>>;

  const Role = modelsRecord[ModelNames.ROLE] as mongooseModel<IRole>;
  const UserPermission = modelsRecord[ModelNames.USER_PERMISSION] as mongooseModel<IUserPermission>;

  return {
    models: {
      Role,
      UserPermission
    },
    businessObjId: result.businessObjId
  };
};

export { 
    getRoleAndUserPermModels
};
