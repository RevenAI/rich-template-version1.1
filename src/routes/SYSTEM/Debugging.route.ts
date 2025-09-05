import { Router } from 'express';
import FirstDebugging from '@/controllers/SYSTEM/debugging/FIRST.controller';

const debuggingRouter = Router();

// Route for testing Redis services
debuggingRouter.get('/test-redis', FirstDebugging.debugRedisServices);
debuggingRouter.post('/test-casl-perm-method', FirstDebugging.debugCalsPermissionModel);
debuggingRouter.get('/test-casl-ability', FirstDebugging.debugCaslAbility);


export default debuggingRouter;