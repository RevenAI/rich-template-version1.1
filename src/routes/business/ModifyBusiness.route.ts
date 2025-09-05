import express from 'express';
import ModifyBusiness from '@/controllers/business/ModifyBusiness.controller';
import isAuthenticated from '@/middlewares/global/isAuthenticated';

/**
 * Express router for business modification operations.
 * @classdesc Handles all routes related to business modifications including:
 * - Updating business information
 * - Soft deleting businesses
 * - Restoring soft-deleted businesses
 * - Permanent business deletion
 */
const modifyBusinessRouter = express.Router();

// Apply global middlewares
modifyBusinessRouter.use(isAuthenticated);

/**
 * @typedef {Object} BusinessRoutes
 * @property {function} update - Update business information
 * @property {function} delete - Soft delete a business
 * @property {function} restore - Restore a soft-deleted business
 * @property {function} permanent-delete - Permanently delete a business
 */

/**
 * Business modification routes
 * @name BusinessModificationRoutes
 * @memberof modifyBusinessRouter
 * @description All routes require authentication via isAuthenticated middleware
 */
modifyBusinessRouter
  /**
   * @route PATCH /:id/update
   * @group Business - Operations related to business management
   * @param {string} id.path.required - Business ID
   * @returns {Object} 200 - Updated business information
   * @returns {Error}  400 - Invalid business ID
   * @returns {Error}  404 - Business not found
   * @returns {Error}  422 - Update validation failed
   * @description Update business information (name, email, phone, website)
   */
  .patch('/:id/update', ModifyBusiness.updateBusiness)

  /**
   * @route DELETE /:id/delete
   * @group Business - Operations related to business management
   * @param {string} id.path.required - Business ID
   * @returns {Object} 200 - Success message with deactivated business info
   * @returns {Error}  400 - Invalid business ID
   * @returns {Error}  404 - Business not found
   * @description Soft delete a business (marks as inactive)
   */
  .delete('/:id/delete', ModifyBusiness.softDeleteBusiness)

  /**
   * @route PATCH /:id/restore
   * @group Business - Operations related to business management
   * @param {string} id.path.required - Business ID
   * @returns {Object} 200 - Restored business information
   * @returns {Error}  400 - Invalid business ID
   * @returns {Error}  404 - No inactive business found
   * @description Restore a previously soft-deleted business
   */
  .patch('/:id/restore', ModifyBusiness.restoreBusiness)

  /**
   * @route DELETE /:id/permanent-delete
   * @group Business - Operations related to business management
   * @param {string} id.path.required - Business ID
   * @returns {Object} 200 - Success message with deleted business info
   * @returns {Error}  400 - Invalid business ID
   * @returns {Error}  404 - Business not found
   * @description Permanently delete a business and all its references (irreversible)
   */
  .delete('/:id/permanent-delete', ModifyBusiness.permanentDeleteBusiness);

export default modifyBusinessRouter;