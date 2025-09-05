import { Request, Response, NextFunction } from 'express';
import AsyncHandler from "express-async-handler";
import { AppError } from "@/utils/tools/appError";
import { ModelNames } from "@/models/dbModels";
import { getSystemModels } from '@/models/SYSTEM-DB/helpers/getSystemModels';
import { formatString, handleNullRequestBody, sanitizeString } from '@/utils/helpers/validations.helper';
import mongoose from 'mongoose';

type RequiredProps = {
  settingsName: string;
  appName: string;
  appVersion: string;
}

class AppSettingsController {

  /**
   * @desc check and ensure req.body is not null or undefined
   * @throw AppError - if no data provided in the req.bod
   * @returns true if no error
   */
  private checkNullRequestBody (reqBody: Request) {
    handleNullRequestBody({
      reqBody,
      customMsg: 'No data provided for app settings configuration',
    });
  }

  /**
   * sanitize and validate provided field value for either create or update mothod
   * @param props 
   * @param isCreating 
   * @returns 
   */
  private sanitizeAndValidateAppSettings(
    props: RequiredProps,
    isCreating: boolean
  ): Partial<RequiredProps> {
    const requiredFields: (keyof RequiredProps)[] = ['settingsName', 'appName', 'appVersion'];
  
    if (isCreating) {
      const missingFields = requiredFields.filter((field) => !props[field]);
  
      if (missingFields.length > 0) {
        throw AppError.BadRequest(
          `Missing required field${missingFields.length > 1 ? 's' : ''}: ${missingFields.join(', ')}` 
        );
      }
    }
  
    const sanitized: Partial<RequiredProps> = {};
  
    for (const [key, value] of Object.entries(props)) {
      if (typeof value === 'string') {
        sanitized[key as keyof RequiredProps] = sanitizeString(formatString(value, 1));
      }
    }
  
    if (Object.keys(sanitized).length === 0) {
      throw AppError.UnprocessableEntity('Invalid or missing processed data');
    }
  
    //debugging
    console.log('[sanitizeAndValidateAppSettings]', sanitized);
  
    return sanitized;
  }

  /**
   * @desc    Create new application settings
   * @route   POST /api/v1/app-settings
   * @access  Public
   */
  public createSettings = AsyncHandler(
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      this.checkNullRequestBody(req.body);
      const { AppSettings } = getSystemModels([ModelNames.APP_SETTINGS]);  
      const { settingsName, appName, appVersion } = req.body;

      // Validate required fields
      const sanitized = this.sanitizeAndValidateAppSettings({
        settingsName,
        appName,
        appVersion,
      }, true);

      // Check for existing settings
      const existingSettings = await AppSettings.findOne({
        $or: [{ settingsName: sanitized.settingsName }]
      });

      if (existingSettings) {
        return next(AppError.Conflict(`${sanitized.settingsName} already exists`));
      }

      const newSettings = await AppSettings.create(req.body);

      res.status(201).json({
        status: 'success',
        data: newSettings
      });
    }
  );

/**
 * @desc    Update application settings
 * @route   PATCH  /api/v1/app-settings/:id
 * @access  Public
 */
public updateSettings = AsyncHandler(
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const { AppSettings } = getSystemModels([ModelNames.APP_SETTINGS]);
    const { id } = req.params;

    this.checkNullRequestBody(req.body);

    const validated = this.sanitizeAndValidateAppSettings(req.body.settingsName, false);

    // Check for name conflicts
    if (validated.settingsName) {
      const conflict = await AppSettings.findOne({
        _id: { $ne: id },
        settingsName: validated.settingsName,
      });

      if (conflict) {
        return next(AppError.Conflict('Settings with this name already exists'));
      }
    }

    const updatedSettings = await AppSettings.findByIdAndUpdate(
      id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!updatedSettings) {
      return next(AppError.NotFound('Settings not found'));
    }

    res.status(200).json({
      status: 'success',
      data: updatedSettings
    });
  }
);

  /**
   * @desc    Get all application settings
   * @route   GET  /api/v1/app-settings
   * @access  Public
   */
  public getAllSettings = AsyncHandler(
    async (req: Request, res: Response): Promise<void> => {
      const { AppSettings } = getSystemModels([ModelNames.APP_SETTINGS]);
      const settings = await AppSettings.find().sort({ createdAt: -1 });

      res.status(200).json({
        status: 'success',
        count: settings.length,
        data: settings
      });
    }
  );

  /**
   * @desc    Get single application settings by ID
   * @route   GET  /api/v1/app-settings/:id
   * @access  Public
   */
  public getSettingsById = AsyncHandler(
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const { AppSettings } = getSystemModels([ModelNames.APP_SETTINGS]);
      if (!req.params.id || !mongoose.Types.ObjectId.isValid(req.params.id)) {
        throw AppError.BadRequest('Invalid settings ID');
      }
      const settings = await AppSettings.findById(req.params.id);

      if (!settings) {
        return next(AppError.NotFound('Settings not found'));
      }

      res.status(200).json({
        status: 'success',
        data: settings
      });
    }
  );

  /**
   * @desc    Get settings by name
   * @route   GET  /api/v1/app-settings/name/:name
   * @access  Public
   */
  public getSettingsByName = AsyncHandler(
    async (req: Request, res: Response, next: NextFunction): Promise<void> => { 
      const { AppSettings } = getSystemModels([ModelNames.APP_SETTINGS]); 
      const { name } = req.params;
  
      if (!name) {
        return next(AppError.BadRequest('Missing settings name'));
      }
  
      const sanitized = this.sanitizeAndValidateAppSettings(
        { settingsName: name } as RequiredProps,
        false
      );
  
      const settings = await AppSettings.findOne({
        settingsName: sanitized.settingsName
      });
  
      if (!settings) {
        return next(AppError.NotFound('Settings not found'));
      }
  
      res.status(200).json({
        status: 'success',
        data: settings
      });
    }
  );

  /**
   * @desc    Delete application settings
   * @route   DELETE  /api/v1/app-settings/:id
   * @access  Public
   */
  public deleteSettings = AsyncHandler(
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const { AppSettings } = getSystemModels([ModelNames.APP_SETTINGS]);
      if (!req.params.id || !mongoose.Types.ObjectId.isValid(req.params.id)) {
        throw AppError.BadRequest('Invalid settings ID');
      }
      const deletedSettings = await AppSettings.findByIdAndDelete(req.params.id);

      if (!deletedSettings) {
        return next(AppError.NotFound('Settings not found or already deleted'));
      }

      res.status(200).json({
        status: 'success',
        data: deletedSettings
      });
    }
  );
  
}

export default new AppSettingsController();