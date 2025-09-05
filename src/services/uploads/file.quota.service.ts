import { IStorageProvider } from '@/types/config/files/FileStorageInterface.type';
import { FileQuota } from '@/types/config/files/FileConfig.type';
import { AppError } from '@/utils/tools/appError';
import config from '@/config/appConfig';

//prepare this for fallback
const allowedMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'application/pdf',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ]

export class FileQuotaService {
  constructor(
    public storageProvider: IStorageProvider,
    public defaultQuota: FileQuota = {
      maxFiles: config.uploads.maxFilesPerUser || 100,
      maxStorageMB: config.uploads.maxStorageMBPerUser || 1024, //1GB
      allowedMimeTypes: config.uploads.allowedMimeTypes || allowedMimeTypes
    }
  ) {}

  public async checkQuota(
    tenantId: string,
    userId: string,
    fileSize: number,
    fileCount: number = 1
  ): Promise<{
    allowed: boolean;
    usedFiles: number;
    usedStorageMB: number;
    remainingFiles: number;
    remainingStorageMB: number;
  }> {
    const usage = await this.storageProvider.getUsage(tenantId, userId);
    const fileSizeMB = fileSize / (1024 * 1024);

    const remainingFiles = this.defaultQuota.maxFiles - usage.fileCount;
    const remainingStorageMB = this.defaultQuota.maxStorageMB - usage.totalSizeMB;

    return {
      allowed: remainingFiles >= fileCount && remainingStorageMB >= fileSizeMB,
      usedFiles: usage.fileCount,
      usedStorageMB: usage.totalSizeMB,
      remainingFiles,
      remainingStorageMB,
    };
  }

  public validateMimeType(mimetype: string): boolean {
    return this.defaultQuota.allowedMimeTypes.includes(mimetype);
  }

  public async enforceQuota(
    tenantId: string,
    userId: string,
    fileSize: number,
    fileCount: number = 1
  ): Promise<void> {
    const quotaCheck = await this.checkQuota(tenantId, userId, fileSize, fileCount);
    
    if (!quotaCheck.allowed) {
      throw AppError.Forbidden(`Storage quota exceeded. Remaining: ${quotaCheck.remainingFiles} files, ${quotaCheck.remainingStorageMB.toFixed(2)}MB`);
    }
  }

  public async getQuota(
    tenantId: string,
    userId: string
  ): Promise<{
    maxFiles: number;
    maxStorageMB: number;
    usedFiles: number;
    usedStorageMB: number;
    remainingFiles: number;
    remainingStorageMB: number;
    allowedMimeTypes: string[];
  }> {
    const usage = await this.storageProvider.getUsage(tenantId, userId);
    
    return {
      maxFiles: this.defaultQuota.maxFiles,
      maxStorageMB: this.defaultQuota.maxStorageMB,
      usedFiles: usage.fileCount,
      usedStorageMB: usage.totalSizeMB,
      remainingFiles: this.defaultQuota.maxFiles - usage.fileCount,
      remainingStorageMB: this.defaultQuota.maxStorageMB - usage.totalSizeMB,
      allowedMimeTypes: this.defaultQuota.allowedMimeTypes,
    };
  }

  /**
 * Safely parses a JSON string into an array of tags.
 *
 * @param {string} value - A JSON-formatted string expected to be an array.
 * @returns {string[]} - Returns the parsed array if valid, otherwise an empty array.
 */
  public safelyParseTags(value: string): string[] {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}