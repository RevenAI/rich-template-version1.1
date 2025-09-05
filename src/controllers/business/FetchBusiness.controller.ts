import { getSystemModels } from "@/models/SYSTEM-DB/helpers/getSystemModels";
import BaseController from "@/controllers/base/Base.controller";
import { ModelNames } from "@/models/dbModels";
import { NextFunction, Request, Response } from "express";
import AsyncHandler from "express-async-handler";
import { AppError } from "@/utils/tools/appError";
import mongoose, { Types } from "mongoose";
import { dbManager } from "@/config/db/dbConnectManager";
import initialConnectSchema from "@/models/InitialConnect.schema";

class fetchBusiness extends BaseController {
  constructor() {
    super(ModelNames.BUSINESS);
  }

  /**
   * @desc    Get all registered businesses
   * @route   GET /api/v1/business
   * @access  Public
   * @returns {Array} List of all businesses
   */
  getAllBusinesses = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);
    
    try {
      const { Business } = await getSystemModels([ModelNames.BUSINESS]);
      if (!Business) throw AppError.NotFound('Business model not found');

      const businesses = await Business.find({})
        .select('-__v -createdAt -updatedAt')
        .lean();

      this._sendResponse({
        res,
        statusCode: 200,
        message: 'All registered businesses retrieved successfully',
        data: businesses
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Get business by ID
   * @route   GET /api/v1/business/id/:id
   * @access  Public
   * @param   {string} id - Business ID
   * @returns {Object} Business document
   */
  getBusinessById = AsyncHandler(async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);
    
    try {
      const { id } = req.params;
      this._isValidObjectId(id);

      const { Business } = getSystemModels([ModelNames.BUSINESS]);
      if (!Business) throw AppError.NotFound('Business model not found');

      const business = await Business.findById(id)
        .select('-__v')
        .lean();

      if (!business) {
        throw AppError.NotFound('Business not found');
      }

      this._sendResponse({
        res,
        statusCode: 200,
        message: 'Business retrieved successfully',
        data: business
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Get business by slug
   * @route   GET /api/v1/business/slug/:slug
   * @access  Public
   * @param   {string} slug - Business slug
   * @returns {Object} Business document
   */
  getBusinessBySlug = AsyncHandler(async (req: Request<{ slug: string }>, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);
    
    try {
      const { slug } = req.params;
      if (!slug) {
        throw AppError.BadRequest('Business slug is required');
      }

      const { Business } = getSystemModels([ModelNames.BUSINESS]);
      if (!Business) throw AppError.NotFound('Business model not found');

      const business = await Business.findOne({ slug })
        .select('-__v')
        .lean();

      if (!business) {
        throw AppError.NotFound('Business not found');
      }

      this._sendResponse({
        res,
        statusCode: 200,
        message: 'Business retrieved successfully',
        data: business
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Check business registration status
   * @route   GET /api/v1/business/status/:identifier
   * @access  Private (Admin only)
   * @param   {string} identifier - Business ID or slug
   * @returns {Object} Registration status
   */
  getRegistrationStatus = AsyncHandler(async (req: Request<{ identifier: string }>, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);
    
    try {
      const { identifier } = req.params;
      if (!identifier) {
        throw AppError.BadRequest('Business identifier is required');
      }

      const { Business } = await getSystemModels([ModelNames.BUSINESS]);
      if (!Business) throw AppError.NotFound('Business model not found');

      const query =  Types.ObjectId.isValid(identifier)
        ? { _id: identifier }
        : { slug: identifier };

      const exists = await Business.exists(query);

      this._sendResponse({
        res,
        statusCode: 200,
        message: 'Registration status checked',
        data: { isRegistered: !!exists }
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    }
  });

  /**
   * @desc    Get business with full registration details
   * @route   GET /api/v1/business/details/:id
   * @access  Private (Admin only)
   * @param   {string} id - Business ID
   * @returns {Object} Business with registration details
   */
  getBusinessWithRegistrationDetails = AsyncHandler(async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);
    let businessConnection: mongoose.Connection | null = null;
    
    try {
      const { id } = req.params;
       this._isValidObjectId(id);

      const { Business, ClientInfo } = await getSystemModels([
        ModelNames.BUSINESS,
        ModelNames.CLIENT_INFO
      ]);
      if (!Business || !ClientInfo) throw AppError.NotFound('Required models not found');

      const business = await Business.findById(id).lean();
      if (!business) throw AppError.NotFound('Business not found');

      const clientInfo = await ClientInfo.findOne({ 
        'business.id': business._id 
      }).lean();

      businessConnection = await dbManager.getBusinessDbConnection(business.slug);
      const InitialConnectModel = businessConnection.model(
        ModelNames.INITIAL_CONNECT,
        initialConnectSchema
      );
      const connectionDetails = await InitialConnectModel.findOne({
        businessIdInSystemDb: business._id
      }).lean();

      this._sendResponse({
        res,
        statusCode: 200,
        message: 'Business registration details retrieved',
        data: {
          business,
          clientInfo,
          connectionDetails
        }
      });
    } catch (error: any) {
      this._catchBlockErrors(error);
    } finally {
      if (businessConnection) await businessConnection.close();
    }
  });
}

export default new fetchBusiness();