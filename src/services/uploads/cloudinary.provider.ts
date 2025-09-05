import { v2 as cloudinary, UploadApiOptions } from 'cloudinary';
import { v4 as uuidv4 } from 'uuid';
import { IFile, IFileUploadResult, IFileDownloadResult } from '@/types/config/files/FileConfig.type';
import { IStorageProvider } from '@/types/config/files/FileStorageInterface.type';
import uploadConfigOptions from '@/config/file/cloudinaryConfig';
import config from '@/config/appConfig';
import { AppError } from '@/utils/tools/appError';
import { MulterFile } from '@/types/config/files/MulterFile.type';
import { sanitizeFilename } from '@/utils/helpers/sanitizer.helper';

export class CloudinaryStorageProvider implements IStorageProvider {
  private readonly MAX_FILE_SIZE = config.uploads.maxFileSizeMB;

  constructor() {
    cloudinary.config(uploadConfigOptions);
  }

  private generatePublicId(
    originalname: string,
    tenantId: string,
    userId: string,
    tags: string[] = []
  ): string {
    const sanitizedFilename = sanitizeFilename(originalname);
    const baseName = sanitizedFilename.replace(/\.[^/.]+$/, '');
    const ext = originalname.split('.').pop();
    const tagPrefix = tags.length > 0 ? tags.join('_') + '_' : '';
    
    return `tenants/${tenantId}/users/${userId}/${tagPrefix}${baseName}_${uuidv4().substring(0, 6)}.${ext}`;
  }

  public async save(
    file: MulterFile,
    options: {
      tenantId: string;
      userId: string;
      isPublic?: boolean;
      tags?: string[];
      overwrite?: boolean;
    }
  ): Promise<IFileUploadResult> {
    try {
      if (!file.path) {
        throw AppError.BadRequest('File path is missing');
      }

      if (file.size > this.MAX_FILE_SIZE) {
        throw AppError.PayloadTooLarge('File size exceeds maximum allowed limit');
      }

      const publicId = this.generatePublicId(
        file.originalname,
        options.tenantId,
        options.userId,
        options.tags
      );

      const uploadOptions: UploadApiOptions = {
        public_id: publicId,
        resource_type: 'auto',
        overwrite: options.overwrite || false,
        tags: options.tags || [],
        context: {
          tenant: options.tenantId,
          user: options.userId,
          original_filename: file.originalname,
        },
      };

      // Use explicit upload for more control
      const uploadResult = await cloudinary.uploader.upload(file.path, uploadOptions);

      const uploadedFile: IFile = {
        id: uuidv4(),
        publicId: uploadResult.public_id,
        filename: file.originalname,
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        url: uploadResult.secure_url,
        encoding: file.encoding,
        tenantId: options.tenantId,
        userId: options.userId,
        isPublic: options.isPublic || false,
        tags: options.tags || [],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          format: uploadResult.format,
          width: uploadResult.width,
          height: uploadResult.height,
          bytes: uploadResult.bytes,
        },
      };

      return {
        success: true,
        file: uploadedFile,
      };
    } catch (error: any) {
      throw AppError.InternalServerError(
        error.message || 'Failed to upload file to Cloudinary',
        error.http_code || 500,
      );
    }
  }

  public async get(
    publicId: string,
    options?: {
      download?: boolean;
      transformation?: Record<string, any>;
    }
  ): Promise<IFileDownloadResult> {
    try {
      const resource = await cloudinary.api.resource(publicId);
      
      if (options?.download) {
        const downloadUrl = cloudinary.url(publicId, {
          ...options?.transformation,
          flags: 'attachment',
        });
        
        return {
          success: true,
          url: downloadUrl,
          headers: {
            'Content-Disposition': `attachment; filename="${resource.original_filename}"`,
            'Content-Length': resource.bytes.toString(),
            'Content-Type': resource.resource_type === 'image'
              ? `image/${resource.format}` 
              : 'application/octet-stream',
          },
        };
      }
      
      return {
        success: true,
        url: resource.secure_url,
      };
    } catch (error: any) {
      throw AppError.UnprocessableEntity(
        error.message || 'Failed to retrieve file',
        error.http_code || 500
      );
    }
  }

  public async delete(publicId: string): Promise<boolean> {
    try {
      const result = await cloudinary.uploader.destroy(publicId);
      return result.result === 'ok';
    } catch (error) {
      throw AppError.InternalServerError('Failed to delete file');
    }
  }

  public async exists(publicId: string): Promise<boolean> {
    try {
      await cloudinary.api.resource(publicId);
      return true;
    } catch (error) {
      return false;
    }
  }

  public async getUsage(tenantId: string, userId?: string): Promise<{
    fileCount: number;
    totalSizeMB: number;
  }> {
    try {
      const prefix = `tenants/${tenantId}${userId ? `/users/${userId}` : ''}`;
      //debugging
      console.log('FILE PATH:', prefix)
      
      const result = await cloudinary.api.resources({
        type: 'upload',
        prefix,
        max_results: 500,
      });
      
      const totalSize = result.resources.reduce((sum: number, resource: any) => sum + resource.bytes, 0);
      
      return {
        fileCount: result.resources.length,
        totalSizeMB: totalSize / (1024 * 1024),
      };
    } catch (error) {
      throw AppError.InternalServerError('Failed to get storage usage');
    }
  }
}
