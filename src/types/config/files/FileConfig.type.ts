export interface IFile {
    id: string;
    publicId: string;
    filename: string;
    originalname: string;
    mimetype: string;
    size: number;
    url: string;
    encoding: string;
    tenantId: string;
    userId: string;
    isPublic: boolean;
    tags: string[];
    createdAt: Date;
    updatedAt: Date;
    metadata: {
      format?: string;
      width?: number;
      height?: number;
      duration?: number;
      [key: string]: any;
    };
  }
  
  export interface IFileUploadResult {
    success: boolean;
    message?: string;
    file?: IFile;
    error?: any;
    quota?: {
      used: number;
      remaining: number;
    };
  }
  
  export interface IFileDownloadResult {
    success: boolean;
    message?: string;
    url?: string;
    stream?: NodeJS.ReadableStream;
    headers?: Record<string, string>;
    error?: any;
  }
  
  export interface FileQuota {
    maxFiles: number;
    maxStorageMB: number;
    allowedMimeTypes: string[];
  }