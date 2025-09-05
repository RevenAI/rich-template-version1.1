import express from 'express';
import SystemSettingsController from '@/controllers/SYSTEM/settings/SystemSettings.controller';
//import isAuthenticated from '@/middlewares/global/isAuthenticated';
//mport { attachAbility } from '@/middlewares/CASL/ability.middleware';

const systemSettingsRouter = express.Router();

// Protected routes (require authentication)
//systemSettingsRouter.use(isAuthenticated);
//systemSettingsRouter.use(attachAbility);

// Admin-only routes
systemSettingsRouter
  .get(
    '/',
    SystemSettingsController.getAllSettings
  )
  .delete(
    '/:id',
    SystemSettingsController.deleteSettings
  );

// Admin or Business Owner routes
systemSettingsRouter
  .post(
    '/',
    SystemSettingsController.createSettings
  )
  .patch(
    '/:id',
    SystemSettingsController.updateSettings
  )
  .get(
    '/:id',
    SystemSettingsController.getSettingsById
  );

export default systemSettingsRouter;