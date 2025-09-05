import multer from 'multer';
import { NextFunction, Request, Response } from 'express';
import { AppError } from '@/utils/tools/appError';
import path from 'path';
import fs from 'fs';
import { VirusScanner } from '@/services/modules/virus.scanner';
import { FileQuotaService } from '@/services/uploads/file.quota.service';
import { CloudinaryStorageProvider } from '@/services/uploads/cloudinary.provider';
import { MulterFile, QuotaInfo } from '@/types/config/files/MulterFile.type';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';

/** 
 * Service for managing file quota validation and enforcement.
 * Uses Cloudinary as the underlying storage provider.
 */
const quotaService = new FileQuotaService(new CloudinaryStorageProvider());

/**
 * Service for scanning files and buffers for viruses using a local or integrated antivirus engine.
 */
const virusScanner = new VirusScanner();

/**
 * Multer disk storage configuration for temporary file uploads.
 * Files are saved to `tmp/uploads/` with a unique name per user and tenant.
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'tmp/uploads';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const tenantId = req.businessContext?.id || 'unknown';
    const userId = req.user?._id || 'unknown';
    cb(null, `upload_${tenantId}_${userId}_${Date.now()}${ext}`);
  },
});

/**
 * Multer file filter that:
 * - Validates MIME types
 * - Enforces storage quota
 * - Performs a basic virus scan on file buffers (if present)
 *
 * @param {Request} req - Express request object (must include `businessContext` and `user`)
 * @param {MulterFile} file - The uploaded file metadata
 * @param {multer.FileFilterCallback} cb - Callback to accept or reject the file
 */
export const fileFilter = async (
  req: Request,
  file: MulterFile,
  cb: multer.FileFilterCallback
) => {
  if (!req.businessContext || !req.user) {
    return cb(AppError.ServiceUnavailable(logEnvBasedMsg(
      'Request object missing required properties.', 
      'File filter is currently unavailable, please try again.'
    )));
  }

  try {
    // 1. Check MIME type
    if (!quotaService.validateMimeType(file.mimetype)) {
      return cb(AppError.BadRequest(`File type ${file.mimetype} not allowed`));
    }

    // 2. Check quota
    await quotaService.enforceQuota(
      req.businessContext.id,
      req.user._id.toString(),
      file.size
    );

    // 3. Perform quick virus scan on file buffer (basic check)
    if (file.buffer) {
      const isSafe = await virusScanner.scanBuffer(file.buffer);
      if (!isSafe) {
        return cb(AppError.UnprocessableEntity('File failed virus scan'));
      }
    }

    cb(null, true);
  } catch (error: any) {
    cb(error);
  }
};

/**
 * Processes uploaded files from a request by:
 * - Extracting files from `req.files`
 * - Scanning each file with a deep virus scan
 * - Cleaning up any infected files
 *
 * @param {Request} req - Express request object
 * @returns {Promise<MulterFile[]>} A promise that resolves with the list of clean files
 * @throws {AppError} If no files were uploaded or a virus is detected
 */
export const processUploadedFiles = async (req: Request): Promise<MulterFile[]> => {
  if (!req.files || (Array.isArray(req.files) && req.files.length === 0)) {
    throw AppError.BadRequest('No files uploaded');
  }

  const files = Array.isArray(req.files) ? req.files : Object.values(req.files).flat();

  // Perform deep virus scan on stored files
  const scanResults = await Promise.all(
    files.map(async file => {
      try {
        const isClean = await virusScanner.scanFile(file.path);
        if (!isClean) {
          await fs.promises.unlink(file.path).catch(() => {});
          return false;
        }
        return true;
      } catch (error) {
        await fs.promises.unlink(file.path).catch(() => {});
        return false;
      }
    })
  );

  if (scanResults.some(result => !result)) {
    await cleanUpFiles(files.map(f => f.path));
    throw AppError.UnprocessableEntity('Virus detected in uploaded files');
  }

  return files;
};

/**
 * Deletes temporary files from disk to clean up after processing.
 *
 * @param {string[]} filePaths - Array of file paths to delete
 * @returns {Promise<void>} A promise that resolves once all files are deleted (errors are silently logged)
 */
export const cleanUpFiles = async (filePaths: string[]): Promise<void> => {
  await Promise.all(
    filePaths.map(path => 
      fs.promises.unlink(path).catch(err => 
        console.error('Cleanup error:', err)
      )
    )
  );
};

/**
 * Multer middleware instance configured with:
 * - Disk storage (`tmp/uploads`)
 * - Maximum file size (100MB)
 * - Maximum number of files (10)
 * - Custom file filter (`fileFilter`)
 */
export const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
    files: 10, // Max 10 files per upload
  },
  fileFilter,
});

/**
 * Checks a user's storage quota for file uploads.
 * 
 * Can be used both:
 * - as an Express middleware (`validateQuotaForRequest(req, res, next)`)
 * - or directly in controllers (`await validateQuotaForRequest(req, res)`)
 * 
 * If quota information is successfully retrieved, it will be attached to `res.locals.quota`.
 * 
 * @function validateQuotaForRequest
 * @param {import('express').Request} req - The Express request object, must contain `businessContext` and `user`.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} [next] - Optional Express next function for middleware usage.
 * @returns {Promise<void>} Resolves when quota check passes, otherwise throws or passes error to `next`.
 * 
 * @throws {AppError} If required context is missing or quota check fails (when used without `next`).
 */
export const validateQuotaForRequest = async (
  req: Request, 
  res: Response, 
  next?: NextFunction
): Promise<void> => {
  try {
    if (!req.businessContext?.id || !req.user?._id) {
      throw AppError.ServiceUnavailable(
        logEnvBasedMsg(
          'Request object missing required properties.', 
          'File filter is currently unavailable, please try again.'
        )
      );
    }

    const quota: QuotaInfo = await quotaService.getQuota(
      req.businessContext.id,
      req.user._id.toString()
    );

    res.locals.quota = quota;

    // If being used as middleware, proceed
    if (next) return next();
  } catch (err) {
    if (next) return next(err); // Forward error in middleware chain
    throw err; // Throw in controller style
  }
};
