import { Request } from 'express';
import { setToRedis, getFromRedis, deleteFromRedis, deleteFromRedisByPattern } from '@/utils/helpers/redis.helper';
import CaslAuthorizationService from '@/services/CASL/authorization.service';
import { AppError } from '@/utils/tools/appError';
import { IPermission } from '@/models/RBAC/Permission.schema';
import { createMockUser } from '../helpers/userMock';

// Mock dependencies
jest.mock('@/utils/helpers/redis.helper');
jest.mock('@/models/BusinessModels.model');

describe('CaslAuthorizationService - Remaining Methods', () => {
  let caslService: CaslAuthorizationService;
  const mockRequest = {
    user: {
      _id: 'user123',
      role: ['admin'],
    },
    businessContext: {
      id: 'business1',
    },
  } as unknown as Request;

  beforeEach(() => {
    jest.clearAllMocks();
    caslService = new CaslAuthorizationService(mockRequest);
  });

  describe('_getCachedUserPermissions', () => {
    const mockUserPermission = {
      user: 'user123',
      permissions: [{ subject: 'User', actions: ['read'] }]
    };

    it('should return user permissions from database when not cached', async () => {
      (getFromRedis as jest.Mock).mockResolvedValue(null);
      (caslService as any).models = {
        UserPermission: {
          findOne: jest.fn().mockResolvedValue(mockUserPermission)
        }
      };

      const result = await (caslService as any)._getCachedUserPermissions(
        'user123',
        'business1',
        'businessObjId123',
        (caslService as any).models.UserPermission
      );

      expect(result).toEqual(mockUserPermission);
      expect(setToRedis).toHaveBeenCalled();
    });

    it('should return cached user permissions when available', async () => {
      (getFromRedis as jest.Mock).mockResolvedValue(JSON.stringify(mockUserPermission));

      const result = await (caslService as any)._getCachedUserPermissions(
        'user123',
        'business1',
        'businessObjId123',
        {} as any
      );

      expect(result).toEqual(mockUserPermission);
    });
  });

  describe('_processRolePermissions', () => {
    const mockRoles = [{
      name: 'admin',
      permissions: [{
        subject: 'User',
        actions: ['read'],
        conditions: { isOwner: true }
      }]
    }];

    it('should process role permissions into CASL rules', async () => {
      (caslService as any)._convertToCaslRule = jest.fn().mockResolvedValue({
        action: ['read'],
        subject: 'User',
        conditions: { isOwner: true }
      });

      const rules = await (caslService as any)._processRolePermissions(mockRoles);
      
      expect(rules).toEqual([{
        action: ['read'],
        subject: 'User',
        conditions: { isOwner: true }
      }]);
    });
  });

  describe('_processUserPermissions', () => {
    const mockUserPermission = {
      permissions: [{
        subject: 'Profile',
        actions: ['update'],
        fields: ['name']
      }],
      inverted: false
    };

    it('should process user permissions into CASL rules', async () => {
      (caslService as any)._convertToCaslRule = jest.fn().mockResolvedValue({
        action: ['update'],
        subject: 'Profile',
        fields: ['name']
      });

      const rules = await (caslService as any)._processUserPermissions(mockUserPermission);
      
      expect(rules).toEqual([{
        action: ['update'],
        subject: 'Profile',
        fields: ['name']
      }]);
    });

    it('should return empty array when no user permissions', async () => {
      const rules = await (caslService as any)._processUserPermissions(null);
      expect(rules).toEqual([]);
    });
  });

  describe('_convertToCaslRule', () => {
    const mockPermission: IPermission = {
      subject: 'User',
      actions: ['read'],
      conditions: { isOwner: true },
      fields: ['id']
    };

    it('should convert permission to CASL rule', async () => {
      (caslService as any)._sanitizeConditions = jest.fn().mockReturnValue({ isOwner: true });
      (caslService as any)._validateFields = jest.fn().mockResolvedValue(true);

      const rule = await (caslService as any)._convertToCaslRule(mockPermission);
      
      expect(rule).toEqual({
        action: ['read'],
        subject: 'User',
        conditions: { isOwner: true },
        fields: ['id']
      });
    });

    it('should throw AppError for invalid action format', async () => {
      await expect((caslService as any)._convertToCaslRule({
        ...mockPermission,
        actions: [123] as any
      })).rejects.toThrow(AppError);
    });
  });

  describe('_sanitizeConditions', () => {
    it('should sanitize conditions object', () => {
      const conditions = { 
        isOwner: true,
        nested: { isAdmin: true }
      };

      const result = (caslService as any)._sanitizeConditions(conditions);
      expect(result).toEqual(conditions);
    });

    it('should throw AppError for prohibited operators', () => {
      expect(() => (caslService as any)._sanitizeConditions({
        $where: 'malicious code'
      })).toThrow(AppError);
    });
  });

  describe('_validateFields', () => {
    it('should validate fields against schema paths', async () => {
      (getFromRedis as jest.Mock).mockResolvedValue(['id', 'name']);
      const isValid = await (caslService as any)._validateFields('User', ['id']);
      expect(isValid).toBe(true);
    });

    it('should return false for invalid fields', async () => {
      (getFromRedis as jest.Mock).mockResolvedValue(['id', 'name']);
      const isValid = await (caslService as any)._validateFields('User', ['invalidField']);
      expect(isValid).toBe(false);
    });
  });

  describe('can', () => {
    const mockUser = createMockUser({ role: ['admin'] });

    it('should check user ability for action on subject', async () => {
      (caslService as any).createAbilityForUser = jest.fn().mockResolvedValue({
        can: jest.fn().mockReturnValue(true)
      });

      const result = await caslService.can(mockUser, 'read', 'User');
      expect(result).toBe(true);
    });
  });

  describe('filterData', () => {
    const mockData = [
      { id: 1, name: 'Test 1' },
      { id: 2, name: 'Test 2' }
    ];

    const mockUser = createMockUser({ role: ['admin'] });

    it('should filter array data based on user permissions', async () => {
      (caslService as any).createAbilityForUser = jest.fn().mockResolvedValue({
        can: jest.fn().mockImplementation((action, subj, item) => item.id === 1)
      });

      const result = await caslService.filterData(mockUser, 'User', mockData);
      expect(result).toEqual([{ id: 1, name: 'Test 1' }]);
    });

    it('should filter single item based on user permissions', async () => {
      (caslService as any).createAbilityForUser = jest.fn().mockResolvedValue({
        can: jest.fn().mockReturnValue(true)
      });

      const result = await caslService.filterData(mockUser, 'User', mockData[0]);
      expect(result).toEqual(mockData[0]);
    });
  });

  describe('updateRolePermissions', () => {
    const mockPermissions: IPermission[] = [{
      subject: 'User',
      actions: ['read']
    }];

    it('should update role permissions', async () => {
      (caslService as any)._getPermModels = jest.fn().mockResolvedValue({
        models: {
          Role: {
            findOneAndUpdate: jest.fn().mockResolvedValue({
              name: 'admin',
              permissions: mockPermissions
            })
          }
        },
        businessObjId: 'businessObjId123'
      });

      (caslService as any)._clearRoleCaches = jest.fn();

      const result = await caslService.updateRolePermissions('admin', mockPermissions);
      expect(result.permissions).toEqual(mockPermissions);
    });

    it('should throw AppError for invalid permissions', async () => {
      await expect(caslService.updateRolePermissions('admin', [{
        subject: 123 as any,
        actions: ['read']
      }])).rejects.toThrow(AppError);
    });
  });

  describe('updateUserPermissions', () => {
    const mockUpdates = {
      permissions: [{
        subject: 'User',
        actions: ['read']
      }]
    };

    it('should update user permissions', async () => {
      (caslService as any)._getPermModels = jest.fn().mockResolvedValue({
        models: {
          UserPermission: {
            findOneAndUpdate: jest.fn().mockResolvedValue({
              user: 'user123',
              permissions: mockUpdates.permissions
            })
          }
        },
        businessObjId: 'businessObjId123'
      });

      (deleteFromRedis as jest.Mock).mockResolvedValue(1);

      const result = await caslService.updateUserPermissions('user123', mockUpdates);
      expect(result.permissions).toEqual(mockUpdates.permissions);
    });
  });

  describe('clearSchemaCache', () => {
    it('should clear schema cache for subject', async () => {
      (deleteFromRedis as jest.Mock).mockResolvedValue(1);
      await caslService.clearSchemaCache('User');
      expect(deleteFromRedis).toHaveBeenCalled();
    });
  });

  describe('_clearRoleCaches', () => {
    it('should clear role caches', async () => {
      (deleteFromRedisByPattern as jest.Mock).mockResolvedValue(5);
      (deleteFromRedis as jest.Mock).mockResolvedValue(1);

      await (caslService as any)._clearRoleCaches('admin');
      
      expect(deleteFromRedisByPattern).toHaveBeenCalled();
      expect(deleteFromRedis).toHaveBeenCalled();
    });
  });

  describe('_clearUserCache', () => {
    it('should clear user caches', async () => {
      (caslService as any).memoryCache = new Map();
      (caslService as any).memoryCache.set('casl:business1:ability:user123', {});
      
      (deleteFromRedis as jest.Mock).mockResolvedValue(1);

      await (caslService as any)._clearUserCache('user123');
      
      expect((caslService as any).memoryCache.size).toBe(0);
      expect(deleteFromRedis).toHaveBeenCalledTimes(2);
    });
  });
});