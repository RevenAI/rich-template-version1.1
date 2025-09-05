import express from 'express';
import isAuthenticated from '@/middlewares/global/isAuthenticated';
import CaslAbilityMiddleware from '@/middlewares/CASL/ability.middleware';
import AsyncHandler from 'express-async-handler';
import RoleController from '@/controllers/RBAC/Role.controller';

const roleRouter = express.Router();

// Apply ability middleware to all routes
roleRouter.use(isAuthenticated);
roleRouter.use(CaslAbilityMiddleware.attachAbility());

/**
 * @swagger
 * tags:
 *   name: Roles
 *   description: Role management endpoints
 */

/**
 * @swagger
 * /api/v1/roles:
 *   post:
 *     summary: Create a new role
 *     tags: [Roles]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RoleCreate'
 *     responses:
 *       200:
 *         description: Role created successfully
 *       400:
 *         description: Invalid input data
 *       403:
 *         description: Forbidden - insufficient permissions
 */
roleRouter.post(
  '/',
  AsyncHandler(RoleController.createRole)
);

/**
 * @swagger
 * /api/v1/roles:
 *   get:
 *     summary: Get all roles
 *     tags: [Roles]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of all roles
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Role'
 *       403:
 *         description: Forbidden - insufficient permissions
 */
roleRouter.get(
  '/',
  AsyncHandler(RoleController.getAllRoles)
);

/**
 * @swagger
 * /api/v1/roles/{roleID}:
 *   get:
 *     summary: Get a specific role by ID
 *     tags: [Roles]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: roleID
 *         schema:
 *           type: string
 *         required: true
 *         description: MongoDB ID of the role to get
 *     responses:
 *       200:
 *         description: Role data
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Role'
 *       400:
 *         description: Invalid role ID format
 *       403:
 *         description: Forbidden - insufficient permissions
 *       404:
 *         description: Role not found
 */
roleRouter.get(
  '/:roleID',
  AsyncHandler(RoleController.getRole)
);

/**
 * @swagger
 * /api/v1/roles/{roleID}:
 *   patch:
 *     summary: Update a role
 *     tags: [Roles]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: roleID
 *         schema:
 *           type: string
 *         required: true
 *         description: MongoDB ID of the role to update
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RoleUpdate'
 *     responses:
 *       200:
 *         description: Role updated successfully
 *       400:
 *         description: Invalid input data
 *       403:
 *         description: Forbidden - insufficient permissions
 *       404:
 *         description: Role not found
 */
roleRouter.patch(
  '/:roleID',
  AsyncHandler(RoleController.updateRole)
);

/**
 * @swagger
 * /api/v1/roles/{roleID}:
 *   delete:
 *     summary: Delete a role
 *     tags: [Roles]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: roleID
 *         schema:
 *           type: string
 *         required: true
 *         description: MongoDB ID of the role to delete
 *     responses:
 *       200:
 *         description: Role deleted successfully
 *       400:
 *         description: Invalid role ID format
 *       403:
 *         description: Forbidden - insufficient permissions
 *       404:
 *         description: Role not found
 *       409:
 *         description: Conflict - role is assigned to users
 */
roleRouter.delete(
  '/:roleID',
  AsyncHandler(RoleController.deleteRole)
);

/**
 * @swagger
 * /api/v1/roles/reset-cache:
 *   post:
 *     summary: Reset role-related caches
 *     tags: [Roles]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               dangerousClear:
 *                 type: boolean
 *                 description: Whether to flush entire Redis cache
 *     responses:
 *       200:
 *         description: Cache reset successfully
 *       422:
 *         description: Cache reset failed
 *       500:
 *         description: Internal server error
 */
roleRouter.post(
  '/reset-cache',
  AsyncHandler(RoleController.resetRoleInMemory)
);

export default roleRouter;