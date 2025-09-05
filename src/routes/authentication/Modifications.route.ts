import express from 'express';
import CaslAbilityMiddleware from '@/middlewares/CASL/ability.middleware';
import isAuthenticated from '@/middlewares/global/isAuthenticated';
import modificationsController from '@/controllers/authentication/Modifications.controller';

const modificationsRouter = express.Router();

// Middleware to ensure authentication and attach user abilities
modificationsRouter.use(isAuthenticated);
modificationsRouter.use(CaslAbilityMiddleware.attachAbility());

// =======================
// UPDATE ROUTES
// =======================

modificationsRouter.patch(
  '/users/:userId',
  modificationsController.updateUser
);

// =======================
// DELETE ROUTES
// =======================

// Delete a regular user (User or Admin access)
modificationsRouter.delete(
  '/users/:userId',
  modificationsController.deleteUser
);

export default modificationsRouter;
