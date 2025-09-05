export interface MulterFile {
    /** Field name specified in the form */
    fieldname: string;
    /** Name of the file on the user's computer */
    originalname: string;
    /** Encoding type of the file */
    encoding: string;
    /** Mime type of the file */
    mimetype: string;
    /** Size of the file in bytes */
    size: number;
    /** The folder to which the file has been saved (DiskStorage) */
    destination?: string;
    /** The name of the file within the destination (DiskStorage) */
    filename?: string;
    /** Location of the uploaded file (DiskStorage) */
    path?: string;
    /** Buffer of the entire file (MemoryStorage) */
    buffer?: Buffer;
    /** Only for image files - dimensions */
    dimensions?: {
      height: number;
      width: number;
    };
  }

 export interface QuotaInfo {
    maxFiles: number;
    maxStorageMB: number;
    usedFiles: number;
    usedStorageMB: number;
    remainingFiles: number;
    remainingStorageMB: number;
    allowedMimeTypes: string[];
  }