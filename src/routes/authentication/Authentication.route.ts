import express from 'express';
import AuthenticationController from '@/controllers/authentication/Authentication.controller';
import isAuthenticated from '@/middlewares/global/isAuthenticated';

const authRouter = express.Router();

//authRouter.use(attachAbility);

//public route and authentications required
authRouter.post(
  '/login',
  AuthenticationController.loginUser
);

// isAuthenticated is not not apply on login route because it is a public route
// therefore is it placed after it as logout and refresh token requires authentication.

authRouter.use(isAuthenticated);

authRouter.post(
  '/logout',
  AuthenticationController.logoutUser
);

authRouter.post(
  '/refresh',
  AuthenticationController.refreshToken
);

export default authRouter;