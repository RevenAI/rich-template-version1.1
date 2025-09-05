import registerUserController from '@/controllers/authentication/RegisterUser.controller';
import express from 'express';

const registerRouter = express.Router();

registerRouter.post(
  '/register',
  registerUserController.registerUser
);

registerRouter.get(
  '/verify-account/:token',
  registerUserController.verifyUserAccount
);

export default registerRouter;
