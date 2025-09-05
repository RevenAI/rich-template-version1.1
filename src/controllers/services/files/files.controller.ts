import { NextFunction, Request, Response } from 'express';
import { CloudinaryStorageProvider } from '@/services/uploads/cloudinary.provider';
import { FileQuotaService } from '@/services/uploads/file.quota.service';
import { AppError } from '@/utils/tools/appError';
import { processUploadedFiles, cleanUpFiles } from '@/middlewares/global/upload.middleware';
import { IFile } from '@/types/config/files/FileConfig.type';
import { ModelNames } from '@/models/dbModels';
import BaseController from '@/controllers/base/Base.controller';
import AsyncHandler from 'express-async-handler';
import { HydratedDocument, Model, Types } from 'mongoose';
import paginateResponse from '@/middlewares/global/paginateResponse';

const quotaService = new FileQuotaService(new CloudinaryStorageProvider());

//hydrate the Role interface
export type FileDoc = HydratedDocument<IFile> & Record<string, unknown>;

/**
 * @class FilesController
 * @extends BaseController
 * @description Controller for handling file operations including upload, download, and management
 */
export class FilesController extends BaseController {
  constructor() {
    super(ModelNames.FILE);
  }

  /**
   * Retrieves the tenant-specific File model and associated business ObjectId.
   *
   * This helper ensures type safety for file operations across the application.
   *
   * @private
   * @returns {Promise<{ FileModel: Model<IFileMongoose>, businessObjId: Types.ObjectId }>}
   *          An object containing the File Mongoose model and the tenant's business ObjectId.
   * @throws {AppError} If the model is missing or business context is invalid.
   */
  private _getFilesModel = async (): Promise<{
    FileModel: Model<FileDoc>;
    businessObjId: Types.ObjectId;
  }> => {
    const { model: FileModel, businessObjId } = await this._getModel<FileDoc>(ModelNames.FILE);

    if (!FileModel || typeof FileModel.modelName !== 'string') {
      throw AppError.NotFound('File model not found');
    }
  
    if (!businessObjId) {
      throw AppError.BadRequest('Missing business context');
    }
  
    return { FileModel, businessObjId };
  };

  /**
   * @method uploadFiles
   * @description Upload multiple files to cloud storage with quota validation
   * @route POST /api/v1/files/upload
   * @access Private (requires authenticated user and business context)
   * 
   * @param {Request} req - Express request object with files in req.files
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next middleware
   * 
   * @returns {Promise<void>} - Returns array of uploaded file metadata
   * 
   * @throws {AppError} - If no files provided, quota exceeded, or upload fails
   */
  uploadFiles = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    //debugging
    console.log('[fileControllrt @ uploadFiels] Request context:', {
      businessContext: req.businessContext,
      user: req.user,
      files: req.files,
      body: req.body
    });

    if (!req.businessContext || !req.user) {
      throw AppError.Unauthorized('Authentication required');
    }

    // Process and validate uploaded files
    const files = await processUploadedFiles(req);
    
    if (!files || files.length === 0) {
      throw AppError.BadRequest('No files uploaded');
    }

   const { FileModel, businessObjId } = await this._getFilesModel();

    // Upload files to Cloudinary and get results
    const uploadResults = await Promise.all(
      files.map(async (file) => {
        const result = await quotaService.storageProvider.save(file, {
          tenantId: req.businessContext!.id,
          userId: req.user!._id.toString(),
          isPublic: req.body.isPublic === 'true',
          tags: req.body.tags ? quotaService.safelyParseTags(req.body.tags) : [],
        });

        // Create file record in database
        const dbFile = await FileModel.create({
          ...result.file,
          business: businessObjId
        });

        return dbFile.toObject();
      })
    );

    // Clean up temp files
    await cleanUpFiles(files.map(f => f.path as string));

    this._sendResponse({
      res,
      statusCode: 201,
      message: 'Files uploaded successfully',
      data: uploadResults,
      meta: {
        count: uploadResults.length,
      },
    });
  });

  /**
   * @method getFile
   * @description Get file metadata or download file by ID
   * @route GET /api/v1/files/:id
   * @access Private (requires authenticated user and business context)
   * 
   * @param {Request} req - Express request object with file ID in params
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next middleware
   * 
   * @returns {Promise<void>} - Returns file metadata or initiates download
   * 
   * @throws {AppError} - If file not found or access denied
   */
  public getFile = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    if (!req.businessContext || !req.user) {
      throw AppError.Unauthorized('Authentication required');
    }

    const { id } = req.params;
    const download = req.query.download === 'true';

    // Get file metadata from database first
    const { FileModel, businessObjId } = await this._getFilesModel();
    const file = await FileModel.findOne({
      _id: id,
      business: businessObjId
    }).lean();

    if (!file) {
      throw AppError.NotFound('File not found');
    }

    // Verify user has access to this file
    if (file.tenantId !== req.businessContext.id || file.userId !== req.user._id.toString()) {
      throw AppError.Forbidden('Access to this file is denied');
    }

    // Get file from storage provider
    const result = await quotaService.storageProvider.get(file.publicId, { download });

    if (download) {
      // Set headers for download
      res.setHeader('Content-Disposition', result.headers?.['Content-Disposition'] ?? 'attachment');
      res.setHeader('Content-Type', result.headers?.['Content-Type'] ?? 'application/octet-stream');
      res.setHeader('Content-Length', result.headers?.['Content-Length'] ?? '0');
      
      // Return the Cloudinary URL for download
      this._sendResponse({
        res,
        message: 'Download URL generated',
        data: {
          downloadUrl: result.url
        }
      });
    }

    this._sendResponse({
      res,
      message: 'File retrieved successfully',
      data: {
        ...file,
        url: result.url, // Include fresh URL
      },
    });
  });

  /**
   * @method deleteFile
   * @description Delete a file by ID (both metadata and actual file)
   * @route DELETE /api/v1/files/:id
   * @access Private (requires authenticated user and business context)
   * 
   * @param {Request} req - Express request object with file ID in params
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next middleware
   * 
   * @returns {Promise<void>} - Returns success message
   * 
   * @throws {AppError} - If file not found or deletion fails
   */
  public deleteFile = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    if (!req.businessContext || !req.user) {
      throw AppError.Unauthorized('Authentication required');
    }

    const { id } = req.params;

    // Get file metadata from database first
    const { FileModel, businessObjId } = await this._getFilesModel();
    const file = await FileModel.findOne({
      _id: id,
      business: businessObjId
    });

    if (!file) {
      throw AppError.NotFound('File not found');
    }

    // Verify user has access to this file
    if (file.tenantId !== req.businessContext.id || file.userId !== req.user._id.toString()) {
      throw AppError.Forbidden('Access to this file is denied');
    }

    // Delete from storage provider
    const deleted = await quotaService.storageProvider.delete(file.publicId);
    if (!deleted) {
      throw AppError.InternalServerError('Failed to delete file from storage');
    }

    // Delete metadata from database
    await FileModel.deleteOne({ _id: id });

    this._sendResponse({
      res,
      message: 'File deleted successfully',
    });
  });

  /**
   * @method updateFileMetadata
   * @description Update file metadata (tags, visibility, etc.)
   * @route PATCH /api/v1/files/:id
   * @access Private (requires authenticated user and business context)
   * 
   * @param {Request} req - Express request object with file ID in params
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next middleware
   * 
   * @returns {Promise<void>} - Returns updated file metadata
   * 
   * @throws {AppError} - If file not found or update fails
   */
  public updateFileMetadata = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    if (!req.businessContext || !req.user) {
      throw AppError.Unauthorized('Authentication required');
    }

    const { id } = req.params;
    const { tags, isPublic } = req.body;

    // Get file metadata from database first
    const { FileModel, businessObjId } = await this._getFilesModel();
    const file = await FileModel.findOne({
      _id: id,
      business: businessObjId
    });

    if (!file) {
      throw AppError.NotFound('File not found');
    }

    // Verify user has access to this file
    if (file.tenantId !== req.businessContext.id || file.userId !== req.user._id.toString()) {
      throw AppError.Forbidden('Access to this file is denied');
    }

    // Update metadata
    const updates: Partial<IFile> = {};
    if (tags) updates.tags = Array.isArray(tags) ? tags : [tags];
    if (typeof isPublic !== 'undefined') updates.isPublic = isPublic;

    const updatedFile = await FileModel.findOneAndUpdate(
      { _id: id, business: businessObjId },
      { $set: updates },
      { new: true, lean: true }
    );

    this._sendResponse({
      res,
      message: 'File metadata updated successfully',
      data: updatedFile,
    });
  });

   /**
   * @method listFiles
   * @description Retrieve a paginated and filtered list of files owned by the current user 
   * within the current business context. Automatically injects tenant, user, and business
   * filters into the request query to ensure data isolation and security.
   * 
   * @route GET /api/v1/files
   * @access Private (requires authenticated user and valid business context)
   *
   * @param {Request} req - Express request object (includes query parameters and context)
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next middleware function
   * 
   * @returns {Promise<void>} Sends JSON response with paginated file list and metadata
   * 
   * @example
   * // Default usage with automatic filtering and pagination:
   * GET /api/v1/files?page=2&limit=10
   * 
   * @example
   * // Filter by tags (array or string), or isPublic flag:
   * GET /api/v1/files?tags=invoice&isPublic=true
   */ 
  public listFiles = AsyncHandler(async (req, res, next) => {
  this._setContext(req, res, next);

  if (!req.businessContext || !req.user) {
    throw AppError.Unauthorized('Authentication required');
  }

  // Get model and business ID from tenant-aware connection
  const { FileModel, businessObjId } = await this._getFilesModel();

  // Set filters dynamically before passing to paginateResponse
  req.query.tenantId = req.businessContext.id;
  req.query.userId = req.user._id.toString();
  req.query.business = businessObjId.toString();

  await paginateResponse<FileDoc>(
    FileModel,
    [req.user.role],
    ['tags'],
    undefined, // You can pass populate options if needed
    {
      exactMatchFields: ['isPublic', 'tags'],
      defaultFilters: {},
    }
  )(req, res, next);
});

  /**
   * @method getQuota
   * @description Get current user's file storage quota information
   * @route GET /api/v1/files/quota
   * @access Private (requires authenticated user and business context)
   * 
   * @param {Request} req - Express request object
   * @param {Response} res - Express response object
   * @param {NextFunction} next - Express next middleware
   * 
   * @returns {Promise<void>} - Returns quota information
   */
  public getQuota = AsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    this._setContext(req, res, next);

    if (!req.businessContext || !req.user) {
      throw AppError.Unauthorized('Authentication required');
    }

    const quota = await quotaService.getQuota(
      req.businessContext.id,
      req.user._id.toString()
    );

    this._sendResponse({
      res,
      message: 'Quota information retrieved',
      data: quota,
    });
  });
}

export default new FilesController();