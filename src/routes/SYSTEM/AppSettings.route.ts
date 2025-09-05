import express from 'express';
import appSettingsController from '@/controllers/SYSTEM/settings/AppSettings.controller';

const applicationSettingsRouter = express.Router();

applicationSettingsRouter
                  .post(
                    '/', 
                    appSettingsController.createSettings
)
applicationSettingsRouter
                  .get('/', appSettingsController.getAllSettings)

applicationSettingsRouter
                  .get('/name/:name', appSettingsController.getSettingsByName)

applicationSettingsRouter
                  .get('/:id', appSettingsController.getSettingsById)

applicationSettingsRouter
                  .patch('/:id', appSettingsController.updateSettings)

applicationSettingsRouter
                  .delete('/:id', appSettingsController.deleteSettings);

export default applicationSettingsRouter;


