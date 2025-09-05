import { Types } from "mongoose";

/**
 * Type representing valid ID formats
 */
type ID = string | Types.ObjectId;

/**
 * Safely converts string IDs to Mongoose ObjectIds
 * @param {ID} id - The ID to convert (string or ObjectId)
 * @returns {Types.ObjectId} The converted ObjectId
 * @throws {Error} If the ID is invalid or unsupported type
 * 
 * @example
 * // Convert string ID
 * const objId = toObjectId("507f1f77bcf86cd799439011");
 * 
 * @example
 * // Pass through existing ObjectId
 * const existingId = new mongoose.Types.ObjectId();
 * const sameId = toObjectId(existingId); // Returns original ObjectId
 */
export const toObjectId = (id: ID): Types.ObjectId => {
  // Return as-is if already ObjectId
  if (id instanceof Types.ObjectId) {
    return id;
  }

  // Handle null/undefined
  if (id == null) {
    throw new Error('ID cannot be null or undefined');
  }

  // Convert string
  if (typeof id === 'string') {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error(`Invalid ID format: ${id}`);
    }
    return new Types.ObjectId(id);
  }

  throw new Error(`Unsupported ID type: ${typeof id}`);
};

/**
 * Bulk version for converting arrays of IDs
 * @param {ID[]} ids - Array of IDs to convert
 * @returns {Types.ObjectId[]} Array of converted ObjectIds
 * @throws {Error} If input is not an array or contains invalid IDs
 * 
 * @example
 * // Convert array of string IDs
 * const objectIds = toObjectIds([
 *   "507f1f77bcf86cd799439011",
 *   "5e9f8f8f8f8f8f8f8f8f8f8"
 * ]);
 */
export const toObjectIds = (ids: ID[]): Types.ObjectId[] => {
  if (!Array.isArray(ids)) {
    throw new Error('Input must be an array');
  }
  return ids.map(toObjectId);
};

/**
 * Type guard to check if a value is a valid ID
 * @param {unknown} value - The value to check
 * @returns {value is ID} Type predicate indicating if value is valid ID
 */
export const isId = (value: unknown): value is ID => {
  return (
    typeof value === 'string' ||
    value instanceof Types.ObjectId
  );
};

/**
 * Safely converts ID to string representation
 * @param {ID} id - The ID to convert
 * @returns {string} String representation of the ID
 */
export const idToString = (id: ID): string => {
  return toObjectId(id).toString();
};

export default {
  toObjectId,
  toObjectIds,
  isId,
  idToString
};