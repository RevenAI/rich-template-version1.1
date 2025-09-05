/* import { Request, Response, NextFunction } from 'express';
import { AppError } from '@/utils/tools/appError';
import { IStorageProvider } from '@/types/config/files/FileStorageInterface.type';
import { FileQuotaService } from '@/services/uploads/file.quota.service';
import { MulterFile } from '@/types/config/files/MulterFile.type';

export const fileQuotaMiddleware = (storageProvider: IStorageProvider) => {
  const quotaService = new FileQuotaService(storageProvider);

  
  const getFilesArray = (files: { [fieldname: string]: MulterFile[] } | MulterFile[] | undefined): MulterFile[] => {
    if (!files) return [];
    if (Array.isArray(files)) return files;
    return Object.values(files).flat();
  };

 
  const calculateTotalSize = (files: MulterFile[]): number => {
    return files.reduce((total, file) => total + (file.size || 0), 0);
  };

  return {
    
    checkUploadQuota: async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.businessContext || !req.user) {
          throw AppError.Unauthorized('Authentication required');
        }

        // Get all files in consistent array format
        const allFiles = [
          ...(req.file ? [req.file] : []),
          ...getFilesArray(req.files as { [fieldname: string]: MulterFile[] } | MulterFile[])
        ];

        const totalSize = calculateTotalSize(allFiles);
        const fileCount = allFiles.length;

        await quotaService.enforceQuota(
          req.businessContext.id,
          req.user._id.toString(),
          totalSize,
          fileCount
        );

        next();
      } catch (error) {
        next(error);
      }
    },

   
    validateFileType: (req: Request, res: Response, next: NextFunction) => {
      try {
        const allFiles = [
          ...(req.file ? [req.file] : []),
          ...getFilesArray(req.files as { [fieldname: string]: MulterFile[] } | MulterFile[])
        ];

        for (const file of allFiles) {
          if (!quotaService.validateMimeType(file.mimetype)) {
            throw AppError.UnprocessableEntity(
              `File type ${file.mimetype} not allowed. ` +
              `Allowed types: ${quotaService.defaultQuota.allowedMimeTypes.join(', ')}`
            );
          }
        }

        next();
      } catch (error) {
        next(error);
      }
    },

    
    getQuotaInfo: async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.businessContext || !req.user) {
          throw AppError.Unauthorized('Authentication required');
        }

        const quota = await quotaService.getQuota(
          req.businessContext.id,
          req.user._id.toString()
        );

        res.locals.quota = quota;
        next();
      } catch (error) {
        next(error);
      }
    }
  };
};

export type FileQuotaMiddleware = ReturnType<typeof fileQuotaMiddleware>; */