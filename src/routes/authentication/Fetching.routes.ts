import express from 'express';
import CaslAbilityMiddleware from '@/middlewares/CASL/ability.middleware';
import isAuthenticated from '@/middlewares/global/isAuthenticated';
import fetchingsController from '@/controllers/authentication/Fetchings.controller';

const fetchingRouter = express.Router();

// Middleware to ensure authentication and attach user abilities
fetchingRouter.use(isAuthenticated);
fetchingRouter.use(CaslAbilityMiddleware.attachAbility());

// =======================
// FETCH ROUTES
// =======================

fetchingRouter.get(
  '/users',
  fetchingsController.fetchUsers
);

fetchingRouter.get(
  '/users/:userId',
  fetchingsController.fetchUser
);


export default fetchingRouter;
