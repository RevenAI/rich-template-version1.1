import CaslAuthorizationService from "@/services/CASL/authorization.service";
import { AuthUser } from "@/types/users/IUsers.type";
import { setToRedis, getFromRedis, deleteFromRedis } from "@/utils/helpers/redis.helper";
import { AppError } from "@/utils/tools/appError";
import { toObjectId } from "@/utils/tools/idConverter";
import { Request, Response, NextFunction } from "express";
import AsyncHandler from "express-async-handler";

const dummyData = {
    name: 'Tijani Ibrahim',
    profession: 'Software Engineer',
    age: '29'
}

class FirstDebugging {
    private testKey = 'testKey:';
    
    //debugging redis config
    public debugRedisServices = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        try {
            // Test set operation
            await setToRedis(this.testKey, dummyData);
            console.log('[FirstDebugging @ testRedisServices]', {
                message: 'Value set to redis successfully'
            });

            // Test get operation
            const storedData = await getFromRedis(this.testKey);
            if (!storedData) {
                throw AppError.UnprocessableEntity('Failed to retrieve data from Redis');
            }
            
            console.log('[FirstDebugging @ testRedisServices]', {
                message: 'Value retrieved from redis successfully',
                data: storedData
            });

            // Verify data integrity
            if (JSON.stringify(storedData) !== JSON.stringify(dummyData)) {
                throw AppError.UnprocessableEntity('Retrieved data does not match original data');
            }

            // Test delete operation
            const deleteResult = await deleteFromRedis(this.testKey);
            if (deleteResult !== 1) {
                throw AppError.UnprocessableEntity('Failed to delete key from Redis');
            }

            console.log('[FirstDebugging @ testRedisServices]', {
                message: 'Value deleted from redis successfully'
            });

            // Verify deletion
            const deletedData = await getFromRedis(this.testKey);
            if (deletedData !== null) {
                throw AppError.UnprocessableEntity('Data still exists in Redis after deletion');
            }

            // Success response
            res.status(200).json({
                success: true,
                message: 'All Redis operations tested successfully',
                operations: {
                    set: true,
                    get: true,
                    delete: true,
                    dataIntegrity: true
                }
            });

        } catch (error: any) {
            console.error('[FirstDebugging @ testRedisServices] Error testing Redis services:', error);
            
            // Clean up in case of error
            try {
                await deleteFromRedis(this.testKey);
            } catch (cleanupError) {
                console.error('[FirstDebugging @ testRedisServices] Cleanup error:', cleanupError);
            }

            res.status(500).json({
                success: false,
                message: 'Redis test failed',
                error: error.message
            });
        }
    });

    // Debugging CASL permission model helper
    public debugCalsPermissionModel = AsyncHandler(
        async (req: Request, res: Response, next: NextFunction) => {
          try {
            const caslServices = new CaslAuthorizationService(req);
            const { models, businessObjId } = await caslServices._getPermModels();
      
            if (!models || !businessObjId) {
              console.log('[FirstDebugging @ testCalsPermissionModel] CASL Perm Method Context:', {
                message: 'No permission context found',
                userId: req.user?._id?.toString(),
              });
      
              res.status(404).json({ message: 'Permission context not found' });
              return; // don't return the Response object, just return void
            }
      
            const responseData = {
                models,
                businessObjId,
                userId: req.user?._id?.toString(),
                role: req.user?.role,
              };

            console.log(
                '[FirstDebugging @ testCalsPermissionModel] CASL Perm Method Context:', 
                responseData
            );
      
            res.status(200).json({
              message: 'Permission model loaded successfully',
              responseData
            });
          } catch (error) {
            console.error('[Error @ testCalsPermissionModel]', error);
            next(error); // don't return anything
          }
        }
      );      

    /**
     * Debug endpoint for testing CASL ability creation
     * @route GET /api/debugs/casl-ability
     * @description Tests the createAbilityForUser functionality with dummy data
     * @returns {Object} Test results with detailed logging
     */
    public debugCaslAbility = AsyncHandler(
        async (req: Request, res: Response, next: NextFunction) => {
            try {
                // Create dummy user data with various permission scenarios
                const dummyUser: AuthUser = {
                    _id: toObjectId('64a1b5c8e8b7f3001c8d7e3a'),
                    email: 'testuser@example.com',
                    role: ['admin', 'customer'],
                    business: req.businessContext?.id || 'test-business',
                    permissions: [],
                    firstName: 'Test',
                    lastName: 'User',
                    isActive: true,
                    isVerified: true,
                    lastLogin: new Date(),
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                const caslService = new CaslAuthorizationService(req);

                console.log('[CASL Debug] Starting ability creation test', {
                    timestamp: new Date().toISOString(),
                    user: {
                        id: dummyUser._id,
                        roles: dummyUser.role,
                        business: dummyUser.business
                    }
                });

                // Test ability creation
                const ability = await caslService.createAbilityForUser(dummyUser);

                console.log('[CASL Debug] Ability created successfully', {
                    abilityRules: ability.rules,
                    ruleCount: ability.rules.length
                });

                // Test permission checks with various subjects
                const testSubjects = [
                    { subject: 'User', action: 'read' },
                    { subject: 'Post', action: 'create' },
                    { subject: 'Settings', action: 'update' }
                ];

                const permissionResults = await Promise.all(
                    testSubjects.map(async ({ subject, action }) => {
                        const canPerform = ability.can(action, subject);
                        console.log(`[CASL Debug] Permission check: ${action} ${subject}`, {
                            allowed: canPerform,
                            details: `User ${canPerform ? 'can' : 'cannot'} ${action} ${subject}`
                        });
                        return { subject, action, allowed: canPerform };
                    })
                );

                // Test data filtering
                const testData = [
                    { id: 1, title: 'Public Post', private: false },
                    { id: 2, title: 'Private Post', private: true }
                ];

                const filteredData = await caslService.filterData(dummyUser, 'Post', testData);
                console.log('[CASL Debug] Data filtering test', {
                    originalCount: testData.length,
                    filteredCount: Array.isArray(filteredData) ? filteredData.length : 0,
                    filteredData
                });

                // Return comprehensive test results
                res.status(200).json({
                    success: true,
                    message: 'CASL ability test completed',
                    results: {
                        abilityRules: ability.rules,
                        permissionChecks: permissionResults,
                        dataFiltering: {
                            originalCount: testData.length,
                            filteredCount: Array.isArray(filteredData) ? filteredData.length : 0,
                            sampleItem: Array.isArray(filteredData) ? filteredData[0] : null
                        },
                        debugInfo: {
                            memoryCacheSize: (caslService as any).memoryCache?.size || 0,
                            userRoles: dummyUser.role,
                            businessContext: req.businessContext
                        }
                    }
                });

            } catch (error) {
                console.error('[CASL Debug] Error during ability test:', {
                    error: error instanceof Error ? error.message : 'Unknown error',
                    stack: error instanceof Error ? error.stack : undefined,
                    timestamp: new Date().toISOString()
                });

                if (error instanceof AppError) {
                    res.status(error.statusCode).json({
                        success: false,
                        message: error.message,
                        //errorDetails: error.getErrorDetails()
                    });
                } else {
                    res.status(500).json({
                        success: false,
                        message: 'CASL ability test failed',
                        error: error instanceof Error ? error.message : 'Unknown error'
                    });
                }
            }
        }
    );




}

export default new FirstDebugging();