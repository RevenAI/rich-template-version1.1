import { isProdMode } from '@/config/appConfig';
import { SchemaOptions } from 'mongoose';

/**
 * Base Mongoose schema options used across all models
 */
export function getMongooseSchemaOptions<T>(): SchemaOptions<T> {
  return {
   // collection: undefined, // Set explicitly per model

    // Auto set timestamp fields
    timestamps: {
      createdAt: 'created_on',
      updatedAt: 'updated_at',
    },

    // Removes the __v version field
    versionKey: false,

    // Enforce strict schema - throw if unknown fields are passed
    //strict: 'throw',

    // Keep empty objects in the document (e.g., for dynamic fields)
    minimize: false,

    // Include virtuals in JSON output & remove sensitive/private fields
    toJSON: {
      virtuals: true,
      getters: true,
      transform: (_doc, ret: any) => {
       // delete ret._id;  //allow _id in the client. You can remove if you wish but know that, that will require you to update some _id use to id, probaly.
        delete ret.password;     // remove sensitive fields
        delete ret.token;        // remove auth tokens
        return ret;
      },
    },

    // Same for .toObject() output (e.g., in logs, tests)
    toObject: {
      virtuals: true,
      getters: true,
      transform: (_doc, ret: any) => {
       // delete ret._id;  //allow _id in the client. You can remove if you wish but know that, that will require you to update some _id use to id, probaly.
        delete ret.password;
        delete ret.token;
        return ret;
      },
    },

    // Keep `id` virtual (stringified _id)
    id: true,

    // Use a custom discriminator field name if using inheritance
   // discriminatorKey: undefined, //'role', // You can change this to `userType`, etc.

    // Prevent automatic index creation in production
    autoIndex: !isProdMode,

    // Always validate data before saving
    validateBeforeSave: true,
  };
}
