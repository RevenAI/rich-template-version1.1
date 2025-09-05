import { NextFunction, Request, Response } from "express";
import BaseController from "../base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import AsyncHandler from "express-async-handler";
import AuthUserFetching from "@/services/authentication/fetching/fetching.service";
import { Types } from "mongoose";
import { AppError } from "@/utils/tools/appError";

/**
 * Controller for handling user data retrieval based on role and permissions.
 * @extends BaseController
 */
class FetchingController extends BaseController {
  constructor() {
    super(ModelNames.USER);
  }

  /**
   * @desc    Fetch multiple users based on the authenticated user's role.
   *          Admins can fetch all users; regular users may have limited access.
   * @route   GET /api/v1/auth/users
   * @access  Private (User or Admin)
   * @param   {Request} req - Express request object containing user context
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {Promise<void>}
   * @throws  {AppError} 403 - If user lacks permission to fetch users
   */
  public fetchUsers = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const { userRole } = this.identifyRequestUser(req);
       if (!userRole) {
        throw AppError.BadRequest('User role is required');
      }
     // this.checkRoleDbCompatibility(userRole, req);
      const authFetchingServices = new AuthUserFetching(req, res, next); 
      await authFetchingServices.fetchUsers(userRole);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Fetch all admin users.
   *          Only accessible by authenticated admins.
   * @route   GET /api/v1/auth/admins
   * @access  Private (Admin only)
   * @param   {Request} req - Express request object containing admin context
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {Promise<void>}
   * @throws  {AppError} 403 - If user lacks admin privileges
   */
  public fetchAdminUsers = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const authFetchingServices = new AuthUserFetching(req, res, next); 
      await authFetchingServices.fetchAdminUsers();
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Fetch a single user by ID and role.
   *          Admins can fetch any user; regular users can fetch themselves.
   * @route   GET /api/v1/auth/users/:userId
   * @access  Private (User or Admin)
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {Promise<void>}
   * @throws  {AppError} 400 - If user ID is invalid
   * @throws  {AppError} 403 - If user lacks permission
   * @throws  {AppError} 404 - If user not found
   */
  public fetchUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const { userRole, userId } = this.identifyRequestUser(req);
      if (!userRole || !userId) {
        throw AppError.BadRequest('Both user role and user id are required');
      }
     // this.checkRoleDbCompatibility(userRole, req);
      const authFetchingServices = new AuthUserFetching(req, res, next); 
      await authFetchingServices.fetchUser(userRole, userId as Types.ObjectId);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Fetch a single admin user by ID.
   *          Only accessible by other admins.
   * @route   GET /api/v1/auth/admins/:userId
   * @access  Private (Admin only)
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {Promise<void>}
   * @throws  {AppError} 400 - If admin ID is invalid
   * @throws  {AppError} 403 - If user lacks admin privileges
   * @throws  {AppError} 404 - If admin not found
   * @throws  {AppError} 422 - If attempting to fetch a restricted admin
   */
  public fetchAdminUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const { userId } = this.identifyRequestUser(req);
       if (!userId) {
        throw AppError.BadRequest('User id is required');
      }
      const authFetchingServices = new AuthUserFetching(req, res, next); 
      await authFetchingServices.fetchAdminUser(userId as Types.ObjectId);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });


  //=========================================================
  // PREVENT ADMIN RESOURCES
  //=========================================================


}

export default new FetchingController();
