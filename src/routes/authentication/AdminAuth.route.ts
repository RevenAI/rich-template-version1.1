import express from 'express';
import isAuthenticated from '@/middlewares/global/isAuthenticated';
import registerUserController from '@/controllers/authentication/RegisterUser.controller';
import authenticationController from '@/controllers/authentication/Authentication.controller';
import fetchingsController from '@/controllers/authentication/Fetchings.controller';
import modificationsController from '@/controllers/authentication/Modifications.controller';

const adminAuthRouter = express.Router();

//admin routes use in default connection
//no multi-tanant aware
adminAuthRouter.post(
  '/register',
  registerUserController.registerAdminUser
);

adminAuthRouter.post(
  '/login',
  authenticationController.loginAdminUser
);

// isAuthenticated is not apply to login and register routes because they are public route
// therefore is it placed after it as logout and refresh token requires authentication.

adminAuthRouter.use(isAuthenticated);

adminAuthRouter.post(
  '/logout',
  authenticationController.logoutAdminUser
);

//fetch methods
adminAuthRouter.get(
  '/',
  fetchingsController.fetchAdminUsers
);
adminAuthRouter.get(
  '/:userId',
  fetchingsController.fetchAdminUser
);

//update methods
adminAuthRouter.patch(
  '/:userId',
  modificationsController.updateAdminUser
);

//delete methods
// Delete an admin user (Admin only)
adminAuthRouter.delete(
  '/:userId',
  modificationsController.deleteAdminUser
);

export default adminAuthRouter;
