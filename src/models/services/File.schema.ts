import { Schema, SchemaDefinition, Types } from 'mongoose';
import { IFile } from '@/types/config/files/FileConfig.type';

// Extend the IFile interface to include Mongoose-specific fields
export interface IFileMongoose extends IFile {
  business: Types.ObjectId;
  __v?: number;
  isDeleted?: boolean;
  secureUrl?: string;
  customMetadata: Types.ObjectId;
  version: number;
  previousVersion?: Types.ObjectId;
}

const fileSchemaDefinition: SchemaDefinition<IFileMongoose> = {
  //actual tenant/business Mongoose ObjectId
  // this the actual tenant/busiess ObjectId in the app system model
  // this id is for perfect isolation of tenant data accross the system and beyound file system alone
  business: {
    type: Schema.Types.ObjectId,
    required: [true, 'Business ID is required'],
  },

  // Tenant association (tenant name in lowercase as can be found in the request (req.businessContext))
  tenantId: {
    type: String,
    required: [true, 'Tenant ID is required'],
  },

  // User who uploaded the file
  userId: {
    type: String,
    required: [true, 'User ID is required'],
  },

  // Cloudinary public ID (unique within Cloudinary)
  publicId: {
    type: String,
    required: [true, 'Public ID is required'],
    unique: true,
    index: true,
  },

  // Original file name
  originalname: {
    type: String,
    required: [true, 'Original filename is required'],
    trim: true,
    maxlength: [255, 'Filename cannot exceed 255 characters'],
  },

  // Stored file name (if different)
  filename: {
    type: String,
    required: [true, 'Filename is required'],
    trim: true,
    maxlength: [255, 'Filename cannot exceed 255 characters'],
  },

  // File MIME type
  mimetype: {
    type: String,
    required: [true, 'MIME type is required'],
  },

  // File size in bytes
  size: {
    type: Number,
    required: [true, 'File size is required'],
    min: [1, 'File size must be at least 1 byte'],
  },

  // Public URL to access the file
  url: {
    type: String,
    required: [true, 'File URL is required'],
    trim: true,
  },

  // Secure URL (HTTPS)
  secureUrl: {
    type: String,
    required: [true, 'Secure file URL is required'],
    trim: true,
  },

  // File encoding if applicable
  encoding: {
    type: String,
    default: null,
  },

  // File visibility
  isPublic: {
    type: Boolean,
    default: false,
    index: true,
  },

  // Tags for categorization
  tags: {
    type: [String],
    default: [],
    index: true,
  },

  // File metadata from Cloudinary
  metadata: {
    format: { type: String },
    width: { type: Number },
    height: { type: Number },
    bytes: { type: Number },
    duration: { type: Number }, // For videos
    pages: { type: Number }, // For PDFs
  },

  // Additional custom metadata
  customMetadata: {
    type: Schema.Types.Mixed,
    default: null,
  },

  // Soft delete flag
  isDeleted: {
    type: Boolean,
    default: false,
    index: true,
  },

  // Version tracking
  version: {
    type: Number,
    default: 1,
  },

  // Reference to previous version if this is an update
  previousVersion: {
    type: Schema.Types.ObjectId,
    ref: 'File',
    default: null,
  },
};

// Create the schema
const fileSchema = new Schema<IFileMongoose>(fileSchemaDefinition, {
  timestamps: true,
  toJSON: {
    virtuals: true,
    versionKey: false,
    transform: (doc, ret) => {
      // Safely delete fields from the returned object
      const { _id, isDeleted, __v, ...rest } = ret;
      return rest;
    },
  },
  toObject: {
    virtuals: true,
    versionKey: false,
    transform: (doc, ret) => {
      const { _id, isDeleted, __v, ...rest } = ret;
      return rest;
    },
  },
});

// Indexes (same as before)
fileSchema.index({ business: 1 });
fileSchema.index({ tenantId: 1, userId: 1 }, { name: 'tenant_user_idx' });
fileSchema.index({ tenantId: 1, tags: 1 }, { name: 'tenant_tags_idx' });
fileSchema.index(
  { tenantId: 1, isPublic: 1, createdAt: -1 },
  { name: 'tenant_public_files_idx' }
);
fileSchema.index({ createdAt: -1 }, { name: 'upload_date_idx' });
fileSchema.index({ 'metadata.format': 1 }, { name: 'file_format_idx' });

// Virtuals (same as before)
fileSchema.virtual('extension').get(function (this: IFileMongoose) {
  return this.originalname.split('.').pop()?.toLowerCase();
});

fileSchema.virtual('sizeMB').get(function (this: IFileMongoose) {
  return (this.size / (1024 * 1024)).toFixed(2);
});

export default fileSchema;