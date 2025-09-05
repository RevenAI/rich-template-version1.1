import { Router } from 'express';
import { FilesController } from '@/controllers/services/files/files.controller';
import { 
  upload,
  validateQuotaForRequest
} from '@/middlewares/global/upload.middleware';
import isAuthenticated from '@/middlewares/global/isAuthenticated';
import Joi from 'joi';
import { validateRequest } from '@/middlewares/context/validator.request';
import { requiresBusinessContext } from '@/middlewares/context/business.middleware';

const filesRouter = Router();
const filesController = new FilesController();

// Apply auth and business context middleware to all routes
filesRouter.use(isAuthenticated);
filesRouter.use(requiresBusinessContext);

/**
 * @route POST /api/v1/files/upload
 * @description Upload multiple files with quota validation
 * @access Private
 * @content-type multipart/form-data
 * @param {File[]} files - Array of files to upload
 * @param {string} [tags] - Optional comma-separated tags for files
 * @param {boolean} [isPublic] - Optional flag to make files public
 */
filesRouter.post(
    '/upload', 
    validateQuotaForRequest,
    upload.array('files'),      //Parses multipart/form-data, populates req.files
    filesController.uploadFiles
);

/**
 * @route GET /api/v1/files
 * @description List all files for current user with pagination
 * @access Private
 * @query {number} [page=1] - Page number
 * @query {number} [limit=10] - Items per page
 * @query {string} [tags] - Comma-separated tags to filter by
 * @query {boolean} [isPublic] - Filter by public/private status
 */
filesRouter.get('/', filesController.listFiles);

/**
 * @route GET /api/v1/files/quota
 * @description Get current user's file storage quota information
 * @access Private
 */
filesRouter.get('/quota', filesController.getQuota);

/**
 * @route GET /api/v1/files/:id
 * @description Get file metadata or download file
 * @access Private
 * @param {string} id - File ID
 * @query {boolean} [download=false] - Set to true to download file
 */
filesRouter.get('/:id', filesController.getFile);

/**
 * @route PATCH /api/v1/files/:id
 * @description Update file metadata (tags, visibility)
 * @access Private
 * @param {string} id - File ID
 * @body {string[]} [tags] - New tags for the file
 * @body {boolean} [isPublic] - New visibility status
 */
filesRouter.patch(
    '/:id',
    validateRequest({
      body: Joi.object({
        tags: Joi.array().items(Joi.string()),
        isPublic: Joi.boolean()
      })
    }),
    filesController.updateFileMetadata
  );

/**
 * @route DELETE /api/v1/files/:id
 * @description Delete a file (both metadata and actual file)
 * @access Private
 * @param {string} id - File ID
 */
filesRouter.delete('/:id', filesController.deleteFile);

export default filesRouter;


