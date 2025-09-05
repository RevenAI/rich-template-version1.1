import express from 'express';
import isAuthenticated from '@/middlewares/global/isAuthenticated';
//import { attachAbility } from '@/middlewares/CASL/ability.middleware';
import CaslAbilityMiddleware from '@/middlewares/CASL/ability.middleware';
import AsyncHandler from 'express-async-handler';
import UserPermissionController from '@/controllers/RBAC/UserPermission.controller';

const userPermissionRouter = express.Router();

// Apply authentication and ability middleware to all routes
userPermissionRouter.use(isAuthenticated);
userPermissionRouter.use(CaslAbilityMiddleware.attachAbility());

/**
 * @swagger
 * tags:
 *   name: User Permissions
 *   description: Endpoints for managing granular user permissions
 */

/**
 * @swagger
 * /api/v1/user-permissions:
 *   post:
 *     summary: Grant or update permissions for a user
 *     tags: [User Permissions]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - permissions
 *             properties:
 *               userId:
 *                 type: string
 *                 description: ID of the user to grant permissions to
 *               permissions:
 *                 type: array
 *                 items:
 *                   $ref: '#/components/schemas/Permission'
 *     responses:
 *       200:
 *         description: Permissions granted successfully
 *       400:
 *         description: Invalid input data
 *       403:
 *         description: Forbidden - insufficient permissions
 *       404:
 *         description: User not found
 */
userPermissionRouter.post(
  '/',
  AsyncHandler(UserPermissionController.grantPermissions)
);

/**
 * @swagger
 * /api/v1/user-permissions/{userId}:
 *   get:
 *     summary: Get permissions for a specific user
 *     tags: [User Permissions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         schema:
 *           type: string
 *         required: true
 *         description: ID of the user to get permissions for
 *     responses:
 *       200:
 *         description: User permissions retrieved successfully
 *       400:
 *         description: Invalid user ID format
 *       403:
 *         description: Forbidden - insufficient permissions
 *       404:
 *         description: Permissions not found
 */
userPermissionRouter.get(
  '/:userId',
  AsyncHandler(UserPermissionController.getUserPermissions)
);

/**
 * @swagger
 * /api/v1/user-permissions/{userId}:
 *   patch:
 *     summary: Update permissions for a user
 *     tags: [User Permissions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         schema:
 *           type: string
 *         required: true
 *         description: ID of the user to update permissions for
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - permissions
 *             properties:
 *               permissions:
 *                 type: array
 *                 items:
 *                   $ref: '#/components/schemas/Permission'
 *     responses:
 *       200:
 *         description: Permissions updated successfully
 *       400:
 *         description: Invalid input data
 *       403:
 *         description: Forbidden - insufficient permissions
 *       404:
 *         description: Permissions not found
 */
userPermissionRouter.patch(
  '/:userId',
  AsyncHandler(UserPermissionController.updatePermissions)
);

/**
 * @swagger
 * /api/v1/user-permissions/{userId}:
 *   delete:
 *     summary: Revoke all permissions for a user
 *     tags: [User Permissions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         schema:
 *           type: string
 *         required: true
 *         description: ID of the user to revoke permissions from
 *     responses:
 *       200:
 *         description: Permissions revoked successfully
 *       400:
 *         description: Invalid user ID format
 *       403:
 *         description: Forbidden - insufficient permissions
 *       404:
 *         description: Permissions not found
 */
userPermissionRouter.delete(
  '/:userId',
  AsyncHandler(UserPermissionController.revokePermissions)
);

export default userPermissionRouter;