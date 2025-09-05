import { Request } from 'express';
import { createMongoAbility } from '@casl/ability';
import { setToRedis, getFromRedis } from '@/utils/helpers/redis.helper';
import CaslAuthorizationService from '@/services/CASL/authorization.service';
import { AppError } from '@/utils/tools/appError';
import { getRoleAndUserPermModels } from '@/models/RBAC/caslModels.helper';
import { createMockUser, mockUserInfo } from '../helpers/userMock';

// Mock dependencies
jest.mock('@/utils/helpers/redis.helper');
jest.mock('@/models/RBAC/caslModels.helper');
jest.mock('@/models/BusinessModels.model');

describe('CaslAuthorizationService', () => {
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

  const mockModels = {
    Role: {
      find: jest.fn(),
      findOneAndUpdate: jest.fn(),
    },
    UserPermission: {
      findOne: jest.fn(),
      findOneAndUpdate: jest.fn(),
    },
  };

  const mockBusinessObjId = 'businessObjectId123';

  beforeEach(() => {
    jest.clearAllMocks();
    caslService = new CaslAuthorizationService(mockRequest);
    
    // Mock getRoleAndUserPermModels
    (getRoleAndUserPermModels as jest.Mock).mockResolvedValue({
      models: mockModels,
      businessObjId: mockBusinessObjId,
    });
  });

  describe('_getPermModels', () => {
    it('should return models and businessObjId when request is valid', async () => {
      const result = await caslService._getPermModels();
      
      expect(result).toEqual({
        models: mockModels,
        businessObjId: mockBusinessObjId,
      });
      expect(getRoleAndUserPermModels).toHaveBeenCalledWith(mockRequest);
    });

    it('should throw AppError when request is missing', async () => {
      const invalidService = new CaslAuthorizationService({} as Request);
      
      await expect(invalidService._getPermModels()).rejects.toThrow(AppError);
      await expect(invalidService._getPermModels()).rejects.toMatchObject({
        message: 'Missing request object in getModels',
        statusCode: 400,
      });
    });

    it('should throw AppError when business context is missing', async () => {
    const invalidService = new CaslAuthorizationService(
        {
            ...mockRequest,
            businessContext: null,
        } as unknown as Request
        );                          
      
      await expect(invalidService._getPermModels()).rejects.toThrow(AppError);
      await expect(invalidService._getPermModels()).rejects.toMatchObject({
        message: 'Business context not available',
        statusCode: 503,
      });
    });

    it('should throw AppError when models are not loaded', async () => {
      (getRoleAndUserPermModels as jest.Mock).mockResolvedValue({});
      
      await expect(caslService._getPermModels()).rejects.toThrow(AppError);
      await expect(caslService._getPermModels()).rejects.toMatchObject({
        message: 'Failed to load business models',
        statusCode: 500,
      });
    });
  });

  describe('_getCachedRoles', () => {
    const mockRoles = [
      { 
        name: 'admin',
        permissions: [
          { subject: 'User', actions: ['create', 'read'] }
        ]
      }
    ];

    beforeEach(() => {
      (getFromRedis as jest.Mock).mockResolvedValue(null);
      mockModels.Role.find.mockResolvedValue(mockRoles);
    });

    it('should return roles from database when not cached', async () => {
      const roles = await (caslService as any)._getCachedRoles(
        ['admin'],
        'business1',
        mockBusinessObjId,
        mockModels.Role
      );
      
      expect(roles).toEqual(mockRoles);
      expect(mockModels.Role.find).toHaveBeenCalledWith({
        name: { $in: ['admin'] },
        business: mockBusinessObjId,
      });
      expect(setToRedis).toHaveBeenCalled();
    });

    it('should return cached roles when available', async () => {
      (getFromRedis as jest.Mock).mockResolvedValue(JSON.stringify(mockRoles));
      
      const roles = await (caslService as any)._getCachedRoles(
        ['admin'],
        'business1',
        mockBusinessObjId,
        mockModels.Role
      );
      
      expect(roles).toEqual(mockRoles);
      expect(mockModels.Role.find).not.toHaveBeenCalled();
    });

    it('should throw AppError when no roles found', async () => {
      mockModels.Role.find.mockResolvedValue([]);
      
      await expect((caslService as any)._getCachedRoles(
        ['admin'],
        'business1',
        mockBusinessObjId,
        mockModels.Role
      )).rejects.toThrow(AppError);
      
      await expect((caslService as any)._getCachedRoles(
        ['admin'],
        'business1',
        mockBusinessObjId,
        mockModels.Role
      )).rejects.toMatchObject({
        message: 'No roles found for admin',
        statusCode: 404,
      });
    });
  });

  describe('_getUserRules', () => {
    const mockUser = createMockUser({ isActive: false });

    const mockRoles = [
      {
        name: 'admin',
        permissions: [
          { subject: 'User', actions: ['create', 'read'] }
        ]
      }
    ];

    const mockUserPermission = {
      user: 'user123',
      permissions: [
        { subject: 'Profile', actions: ['update'] }
      ]
    };

    beforeEach(() => {
      // Mock _getCachedRoles
      (caslService as any)._getCachedRoles = jest.fn().mockResolvedValue(mockRoles);
      
      // Mock _getCachedUserPermissions
      (caslService as any)._getCachedUserPermissions = jest.fn().mockResolvedValue(mockUserPermission);
      
      // Mock _processRolePermissions and _processUserPermissions
      (caslService as any)._processRolePermissions = jest.fn().mockResolvedValue([
        { action: ['create', 'read'], subject: 'User' }
      ]);
      
      (caslService as any)._processUserPermissions = jest.fn().mockResolvedValue([
        { action: ['update'], subject: 'Profile' }
      ]);
    });

    it('should combine role and user permissions into rules', async () => {
      const rules = await (caslService as any)._getUserRules(mockUser);
      
      expect(rules).toEqual([
        { action: ['create', 'read'], subject: 'User' },
        { action: ['update'], subject: 'Profile' }
      ]);
      
      expect((caslService as any)._getCachedRoles).toHaveBeenCalledWith(
        ['admin'],
        'business1',
        mockBusinessObjId,
        mockModels.Role
      );
      
      expect((caslService as any)._getCachedUserPermissions).toHaveBeenCalledWith(
        'user123',
        'business1',
        mockBusinessObjId,
        mockModels.UserPermission
      );
    });

    it('should throw AppError when user has no roles', async () => {
      await expect((caslService as any)._getUserRules({
        _id: 'user123',
        role: []
      })).rejects.toThrow(AppError);
      
      await expect((caslService as any)._getUserRules({
        _id: 'user123',
        role: []
      })).rejects.toMatchObject({
        message: 'Invalid user roles',
        statusCode: 400,
      });
    });

    it('should throw AppError when no valid permissions exist', async () => {
      (caslService as any)._processRolePermissions = jest.fn().mockResolvedValue([]);
      (caslService as any)._processUserPermissions = jest.fn().mockResolvedValue([]);
      
      await expect((caslService as any)._getUserRules(mockUser)).rejects.toThrow(AppError);
      await expect((caslService as any)._getUserRules(mockUser)).rejects.toMatchObject({
        message: 'No valid permissions defined',
        statusCode: 403,
      });
    });
  });

  describe('createAbilityForUser', () => {
    const mockUser = createMockUser({ isActive: false });

    const mockRules = [
      { action: ['create', 'read'], subject: 'User' }
    ];

    beforeEach(() => {
      // Mock _getUserRules
      (caslService as any)._getUserRules = jest.fn().mockResolvedValue(mockRules);
      
      // Mock memory cache
      (caslService as any).memoryCache = new Map();
    });

    it('should create ability from fresh rules when no cache exists', async () => {
      const ability = await caslService.createAbilityForUser(mockUser);
      
      expect(ability).toBeInstanceOf(createMongoAbility().constructor);
      expect(ability.rules).toEqual(mockRules);
      expect((caslService as any)._getUserRules).toHaveBeenCalledWith(mockUser);
    });

    it('should use memory cache when available', async () => {
      const cacheKey = `casl:business1:ability:user123`;
      (caslService as any).memoryCache.set(cacheKey, {
        rules: mockRules,
        expires: Date.now() + 30000 // 30 seconds in future
      });
      
      const ability = await caslService.createAbilityForUser(mockUser);
      
      expect(ability).toBeInstanceOf(createMongoAbility().constructor);
      expect(ability.rules).toEqual(mockRules);
      expect((caslService as any)._getUserRules).not.toHaveBeenCalled();
    });

    it('should use Redis cache when available', async () => {
      (getFromRedis as jest.Mock).mockResolvedValue(JSON.stringify(mockRules));
      
      const ability = await caslService.createAbilityForUser(mockUser);
      
      expect(ability).toBeInstanceOf(createMongoAbility().constructor);
      expect(ability.rules).toEqual(mockRules);
      expect((caslService as any)._getUserRules).not.toHaveBeenCalled();
      
      // Verify memory cache was updated
      const cacheKey = `casl:business1:ability:user123`;
      expect((caslService as any).memoryCache.get(cacheKey)).toEqual({
        rules: mockRules,
        expires: expect.any(Number)
      });
    });

    it('should return empty ability when user has no roles', async () => {
        await expect(caslService.createAbilityForUser(mockUserInfo)).rejects.toThrow(AppError);
    });

    it('should return empty ability when error occurs', async () => {
      (caslService as any)._getUserRules = jest.fn().mockRejectedValue(new Error('Test error'));
      
      const ability = await caslService.createAbilityForUser(mockUser);
      
      expect(ability).toBeInstanceOf(createMongoAbility().constructor);
      expect(ability.rules).toEqual([]);
    });
  });

  // Additional test cases for edge cases and error scenarios
  describe('Error Handling', () => {
    const mockUser = createMockUser({ role: ['admin'] });

    it('should handle Redis errors gracefully', async () => {
      (getFromRedis as jest.Mock).mockRejectedValue(new Error('Redis error'));
      (caslService as any)._getUserRules = jest.fn().mockResolvedValue([
        { action: ['read'], subject: 'User' }
      ]);
      
      const ability = await caslService.createAbilityForUser(mockUser);
      
      expect(ability).toBeInstanceOf(createMongoAbility().constructor);
      expect(ability.rules).toEqual([{ action: ['read'], subject: 'User' }]);
    });

    it('should handle database errors in _getCachedRoles', async () => {
      mockModels.Role.find.mockRejectedValue(new Error('DB error'));
      
      await expect((caslService as any)._getCachedRoles(
        ['admin'],
        'business1',
        mockBusinessObjId,
        mockModels.Role
      )).rejects.toThrow();
    });
  });
});