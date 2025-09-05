import { NextFunction, Request, Response } from "express";
import BaseController from "../base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import AsyncHandler from "express-async-handler";
import AuthenticationServices from "@/services/authentication/login/authenticationServices.service";

/**
 * Controller for handling user authentication (login/logout) operations
 * @extends BaseController
 */
class AuthenticationController extends BaseController {
  constructor() {
    super(ModelNames.USER);
  }

  /**
   * @desc    Authenticate user and generate tokens
   * @route   POST /api/v1/auth/login
   * @access  Public
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {void}
   * @throws  {AppError} 400 - If credentials are invalid
   * @throws  {AppError} 401 - If authentication fails
   * @throws  {AppError} 403 - If account is not verified
   */
  public loginUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const { role: userRole } = await this._getUserRoleFromPreAuthRecord(req);

      // Initialize authentication service with the current request context
      const authService = new AuthenticationServices(req, res, next);

      // Delegate authentication to the service
      await authService.authenticateUser(userRole);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Authenticate admin user and generate tokens
   * @route   POST /api/v1/auth/admins/login
   * @access  Protected
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {void}
   * @throws  {AppError} 400 - If credentials are invalid
   * @throws  {AppError} 401 - If authentication fails
   * @throws  {AppError} 403 - If account is not verified
   */
  public loginAdminUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {

      // Initialize authentication service with the current request context
      const authService = new AuthenticationServices(req, res, next);

      // Delegate authentication to the service
      await authService.authenticateAdminUser();
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Logout user by clearing tokens and updating status
   * @route   POST /api/v1/auth/logout
   * @access  Private (requires valid access token)
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {void}
   * @throws  {AppError} 401 - If no authenticated user found
   */
  public logoutUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {

      // Initialize authentication service with the current request context
      const authService = new AuthenticationServices(req, res, next);

      // Delegate logout to the service
      await authService.logoutUser();
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Logout admin user by clearing tokens and updating status
   * @route   POST /api/v1/auth/admins/logout
   * @access  Private (requires valid access token)
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {void}
   * @throws  {AppError} 401 - If no authenticated user found
   */
  public logoutAdminUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      // Initialize authentication service with the current request context
      const authService = new AuthenticationServices(req, res, next);

      // Delegate logout to the service
      await authService.logoutAdminUser();
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Refresh access token using refresh token
   * @route   POST /api/v1/auth/refresh
   * @access  Public (requires valid refresh token)
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {void}
   * @throws  {AppError} 401 - If refresh token is invalid or expired
   */
  public refreshToken = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      // Initialize authentication service with the current request context
      const authService = new AuthenticationServices(req, res, next);

      // Delegate token refresh to the service
       await authService.refreshToken();
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

}

export default new AuthenticationController();