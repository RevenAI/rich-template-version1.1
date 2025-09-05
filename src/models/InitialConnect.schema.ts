import { formatString, sanitizeString } from "@/utils/helpers/validations.helper";
import mongoose from "mongoose";
const { Schema } = mongoose;

const initialConnectSchema = new Schema({
  businessName: {
    type: String,
    trim: true,
  },
  businessSlug: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    match: [/^[a-z0-9-]+$/, 'Slug can only contain letters, numbers, and hyphens'],
    set: (value: string) => sanitizeString(formatString(value, 3)),
  },
  businessIdInSystemDb: {
    type: Schema.Types.ObjectId,
  },
  isApproved: {
    type: Boolean,
    default: false,
  }
}, {
  timestamps: true,
});

export default initialConnectSchema;
