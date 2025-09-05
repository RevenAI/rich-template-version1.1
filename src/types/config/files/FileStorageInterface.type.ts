import { IFileDownloadResult, IFileUploadResult } from '@/types/config/files/FileConfig.type';
import { MulterFile } from '@/types/config/files/MulterFile.type'; 

export interface IStorageProvider {
  save(
    file: MulterFile,
    options: {
      tenantId: string;
      userId: string;
      isPublic?: boolean;
      tags?: string[];
      overwrite?: boolean;
    }
  ): Promise<IFileUploadResult>;
  
  get(publicId: string, options?: {
    download?: boolean;
    transformation?: Record<string, any>;
  }): Promise<IFileDownloadResult>;
  
  delete(publicId: string): Promise<boolean>;
  exists(publicId: string): Promise<boolean>;
  getUsage(tenantId: string, userId?: string): Promise<{
    fileCount: number;
    totalSizeMB: number;
  }>;
}