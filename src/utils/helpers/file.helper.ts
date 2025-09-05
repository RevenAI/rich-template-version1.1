import { IFile } from '@/types/config/files/FileConfig.type';
import { AppError } from '@/utils/tools/appError';
import fs from 'fs'
import { simpleLogger } from '@/utils/helpers/simpleLogger';

/**
 * Sanitizes file metadata before sending to client
 * @param file File object from database/storage
 * @returns Sanitized file object without sensitive data
 */
export const sanitizeFile = (file: IFile): Partial<IFile> => {
  if (!file) throw AppError.InternalServerError('Invalid file object');

  // Whitelist allowed properties
  const { 
    publicId, 
   // path, 
    encoding, 
    metadata, 
    tenantId, 
    userId,
    ...sanitized 
  } = file;

  // Add safe metadata
  return {
    ...sanitized,
    id: file.id,
    url: file.url,
    createdAt: file.createdAt,
    metadata: {
      format: file.metadata?.format,
      dimensions: file.metadata?.width && file.metadata?.height 
        ? `${file.metadata.width}x${file.metadata.height}`
        : undefined,
      duration: file.metadata?.duration
    }
  };
};

/**
 * Validates file MIME type against allowed types
 * @param mimeType File MIME type
 * @param allowedTypes Array of allowed MIME types
 * @throws AppError if invalid type
 */
export const validateMimeType = (
  mimeType: string, 
  allowedTypes: string[]
): void => {
  if (!mimeType) throw AppError.BadRequest('File type cannot be determined');
  
  const normalizedTypes = allowedTypes.map(t => t.toLowerCase());
  if (!normalizedTypes.includes(mimeType.toLowerCase())) {
    throw AppError.BadRequest(`File type ${mimeType} not allowed`);
  }
};

/**
 * Cleans up temporary files with error handling
 * @param filePaths Array of file paths to delete
 */
export const cleanUpTempFiles = async (filePaths: string[]): Promise<void> => {
  await Promise.all(
    filePaths.map(async (path) => {
      try {
        await fs.promises.unlink(path);
      } catch (err: any) {
        simpleLogger.error(`Failed to delete temp file ${path}:`, err);
        //Continue even if some deletions fail
      }
    })
  );
};