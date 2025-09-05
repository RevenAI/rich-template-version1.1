import { NextFunction, Request, Response } from "express";
import BaseController from "../base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import AsyncHandler from "express-async-handler";
import { Types } from "mongoose";
import { AppError } from "@/utils/tools/appError";
import AuthModificationsServices from "@/services/authentication/modifications/modifications.service";

/**
 * Controller for handling user modifications including updates and deletions
 * @extends BaseController
 */
class ModificationsController extends BaseController {
  constructor() {
    super(ModelNames.USER);
  }

  /**
   * @desc    Update a user's information based on their role
   * @route   PUT /api/v1/auth/users/:userId
   * @access  Private (User or Admin)
   * @param   {Request} req - Express request object containing user data
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {Promise<void>}
   * @throws  {AppError} 400 - If user ID is invalid
   * @throws  {AppError} 403 - If user doesn't have permission
   * @throws  {AppError} 404 - If user not found
   */
  public updateUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const { userRole, userId } = this.identifyRequestUser(req);
       if (!userRole || !userId) {
              throw AppError.BadRequest('Both user role and user id are required');
        }
     // this.checkRoleDbCompatibility(userRole, req);
      const authModificationServices = new AuthModificationsServices(req, res, next); 
      await authModificationServices.updateUser(userRole, userId as Types.ObjectId);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Update an admin user's information
   * @route   PUT /api/v1/auth/admins/:userId
   * @access  Private (Admin only)
   * @param   {Request} req - Express request object containing admin data
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {Promise<void>}
   * @throws  {AppError} 400 - If admin ID is invalid
   * @throws  {AppError} 403 - If user doesn't have admin privileges
   * @throws  {AppError} 404 - If admin not found
   */
  public updateAdminUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const { userId } = this.identifyRequestUser(req);
       if (!userId) {
              throw AppError.BadRequest('User id is required');
        }
      const authModificationServices = new AuthModificationsServices(req, res, next); 
      await authModificationServices.updateAdminUser(userId as Types.ObjectId);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Delete a user based on their role
   * @route   DELETE /api/v1/auth/users/:userId
   * @access  Private (User or Admin)
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {Promise<void>}
   * @throws  {AppError} 400 - If user ID is invalid
   * @throws  {AppError} 403 - If user doesn't have permission
   * @throws  {AppError} 404 - If user not found
   */
  public deleteUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const { userRole, userId } = this.identifyRequestUser(req);
       if (!userRole || !userId) {
              throw AppError.BadRequest('Both user role and user id are required');
       }
     // this.checkRoleDbCompatibility(userRole, req);
      const authModificationServices = new AuthModificationsServices(req, res, next); 
      await authModificationServices.deleteUser(userId as Types.ObjectId, userRole, true);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Delete an admin user
   * @route   DELETE /api/v1/auth/admins/:userId
   * @access  Private (Admin only)
   * @param   {Request} req - Express request object
   * @param   {Response} res - Express response object
   * @param   {NextFunction} next - Express next function
   * @returns {Promise<void>}
   * @throws  {AppError} 400 - If admin ID is invalid
   * @throws  {AppError} 403 - If user doesn't have admin privileges
   * @throws  {AppError} 404 - If admin not found
   * @throws  {AppError} 422 - If trying to delete last admin
   */
  public deleteAdminUser = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    try {
      const { userId } = this.identifyRequestUser(req);
       if (!userId) {
              throw AppError.BadRequest('Both user role and user id are required');
        }
      const authModificationServices = new AuthModificationsServices(req, res, next); 
      await authModificationServices.deleteAdminUser(userId as Types.ObjectId, true);
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  //====================================================================
  // PRIVATE METHODS
  //====================================================================

  /**
   * Extracts and validates user ID from request parameters
   * Optionally retrieves the user's role from pre-auth records
   * 
   * @private
   * @param {Request} req - Express request object
   * @param {boolean} [withRole=true] - Whether to include user role in response
   * @returns {Promise<{userId: Types.ObjectId, userRole?: UserRole}>} Object containing user ID and optional role
   * @throws {AppError} 400 - If provided ID is invalid
   * @throws {AppError} 404 - If user not found when fetching role
   */
 // private async retrieveUserIdAndRoleFromReq(
 //   req: Request,
 //   withRole: boolean = true
 // ): Promise<{ userId: Types.ObjectId; userRole?: UserRole }> {
 //   const userIdParam = req.params.userId;
 //   this._isValidObjectId(userIdParam); // Throws if invalid
//
 //   let userRole: UserRole | undefined;
//
 //   if (withRole) {
  //    ({ role: userRole } = await this._getUserRoleFromPreAuthRecord(req));
  //  }
//
 //   return {
 //     userId: toObjectId(userIdParam),
 //     userRole
 //   };
 // }
}

export default new ModificationsController();