import { NextFunction, Request, Response } from "express";
import BaseController from "../base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import AsyncHandler from "express-async-handler";
import { AppError } from "@/utils/tools/appError";
import RegistrationServices from "@/services/authentication/registration/registration.service";
import { userRoles } from "@/lib/userRoles";
import { UserRole } from "@/types/users/IUsers.type";

/**
 * Controller for handling user registration and verification
 * @extends BaseController
 */
class RegisterController extends BaseController {
  constructor() {
    super(ModelNames.USER);
  }

  /**
   * @desc    Register a new user based on role
   * @route   POST /api/v1/auth/register
   * @access  Public
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {void}
   * @throws  {AppError} 400 - If role is missing or invalid
   */
  public registerUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
     const { role: userRole } = await this._getUserRoleFromPreAuthRecord(req);

      // Initialize registration service with the current request context
      const registrationService = new RegistrationServices(req, res, next); 

      // Delegate registration to the service
      await registrationService.registerUser(userRole);
    } catch (error: any) {
      this._catchBlockErrors(error); 
    }
  });

  /**
   * @desc    Verify user account using verification token
   * @route   GET /api/v1/auth/verify-account/:token/:role
   * @access  Public
   * @param   {Request<{ token: string }>} req - Express request object with token parameter
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {void}
   * @throws  {AppError} 400 - If token is missing or invalid
   */
  public verifyUserAccount = AsyncHandler(async (
    req: Request<{ token: string }, any, any, { role?: UserRole }>, 
    res: Response, 
    next: NextFunction
  ) => {
    this._setContext(req, res, next);

    try {
      const { token } = req.params;
      const { role } = req.query;

      if (!token) {
        throw AppError.BadRequest('Verification token is required');
      }

      if (!role || !Object.values(userRoles).includes(role as UserRole)) {
        throw AppError.BadRequest('Valid user role is required for verification');
      }

      const registrationService = new RegistrationServices(req, res, next);
      await registrationService.verifyAccount(token, role as UserRole);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

    /**
   * @desc    Register a new admin user
   * @route   POST /api/v1/auth/admins/register
   * @access  Public
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {void}
   */
    public registerAdminUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
      this._setContext(req, res, next);
  
      try {
        // Initialize registration service with the current request context
        const registrationService = new RegistrationServices(req, res, next); 
  
        // Delegate registration to the service
        await registrationService.registerAdmin();
      } catch (error: any) {
        this._catchBlockErrors(error); 
      }
    });
  
}

export default new RegisterController();