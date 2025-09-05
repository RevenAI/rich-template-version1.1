import express from 'express';
import PermissionController from '@/controllers/business/Permission.controller';
//import isAuthenticated from '@/middlewares/global/isAuthenticated';
//import isSystemAdmin from '@/middlewares/global/isSystemAdmin';

/**
 * @classdesc Router for handling registration permission related operations
 * @name permissionsRouter
 * @router
 */
const permissionsRouter = express.Router();

// Apply global middlewares (all routes require authentication and system admin access)
//permissionsRouter.use(isAuthenticated); 
//permissionsRouter.use(isSystemAdmin);

/**
 * @desc    Main route for registration permission operations
 * @route   /api/v1/business
 */
permissionsRouter
  /**
   * @desc    Create a new registration permission
   * @route   POST /api/v1/business/create-perm
   * @access  Private (System Admin)
   * @body    {Object} body - Request body containing permission details
   * @returns {Object} Created registration permission document
   */
  .post(
    '/create-perm',
    PermissionController.createRegPerm
  )
  
  /**
   * @desc    Get all registration permissions with pagination
   * @route   GET /api/v1/business/reg-permits
   * @access  Private (Admin)
   * @query   {number} [page=1] - Page number
   * @query   {number} [limit=10] - Items per page
   * @query   {string} [sort=-createdAt] - Sort field and direction
   * @returns {Object} Paginated list of registration permissions
   */
  .get(
    '/reg-permits',
    PermissionController.getAllRegPermits
  )
  
  /**
   * @desc    Get single registration permission by ID
   * @route   GET /api/v1/business/reg-permits/:id
   * @access  Private (Admin)
   * @param   {string} id - Registration permission ID
   * @returns {Object} Registration permission document
   */
  .get(
    '/reg-permits/:id',
    PermissionController.getRegPermit
  )
  
  /**
   * @desc    Update a registration permission
   * @route   PATCH /api/v1/business/reg-permits/:id
   * @access  Private (Admin)
   * @param   {string} id - Registration permission ID
   * @body    {Object} body - Fields to update
   * @returns {Object} Updated registration permission document
   */
  .patch(
    '/reg-permits/:id',
    PermissionController.updateRegPermit
  )
  
  /**
   * @desc    Delete a registration permission
   * @route   DELETE /api/v1/business/reg-permits/:id
   * @access  Private (Admin)
   * @param   {string} id - Registration permission ID
   * @returns {void} 204 No Content
   */
  .delete(
    '/reg-permits/:id',
    PermissionController.deleteRegPermit
  );

export default permissionsRouter;