import { createMongoAbility, ForbiddenError } from '@casl/ability';
import { Request, Response, NextFunction } from 'express';
import { AppError } from '@/utils/tools/appError';
import CaslAuthorizationService from '@/services/CASL/authorization.service';
import { __debug } from '../../config/others/debuggingConfig';
import { AuthUser } from '@/types/users/IUsers.type';
import { Actions, Subjects, SystemAbility } from '@/services/CASL/authCaslData';

/**
 * Extended Express Request interface with authentication and authorization properties
 * 
 * @interface AuthenticatedRequest
 * @extends {Request}
 * @property {AuthUser} user - The authenticated user
 * @property {SystemAbility} ability - The CASL ability instance
 * @property {CaslAuthorizationService} abilityService - The CASL authorization service
 */

/**
 * CASL Middleware for handling authorization in Express applications
 * 
 * @class CaslMiddleware
 * @description Provides middleware for attaching CASL abilities to requests,
 * checking permissions, and filtering responses based on user permissions
 */
class CaslAbilityMiddleware {
  /**
   * Attaches CASL ability and ability service to the request object
   * 
   * @static
   * @returns {Function} Express middleware function
   * 
   * @example
   * // Apply globally to all routes
   * app.use(CaslMiddleware.attachAbility());
   * 
   * @example
   * // Apply to specific route
   * router.get('/protected', CaslMiddleware.attachAbility(), controller.handler);
   */
  public static attachAbility() {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        const authService = new CaslAuthorizationService(req);
        const AuthAbility = await authService.createAbilityForUser(req.user as AuthUser);
        
        req.ability = AuthAbility as SystemAbility;
        req.abilityService = authService;
        
        next();
      } catch (error) {
        const authService = new CaslAuthorizationService(req);
        
        if (error instanceof Error) {
          __debug({
            message: 'Failed to attach ability to request',
            error
        });
        } else {
          __debug(
            'Failed to attach ability to request (unknown error)', 
          );
        }
        
        req.ability = createMongoAbility([]) as SystemAbility;
        req.abilityService = authService;
        
        next();
      }
    };
  }

  /**
   * Checks if user has permission to perform an action on a subject
   * 
   * @static
   * @param {Actions} action - The action to check (e.g., 'read', 'update', 'delete')
   * @param {Subjects} subject - The subject type (e.g., 'User', 'Post')
   * @param {(req: AuthenticatedRequest) => any} [getSubject] - Optional function to get subject instance
   * @returns {Function} Express middleware function
   * 
   * @example
   * // Basic usage with ID from route params
   * router.get('/users/:id', 
   *   CaslMiddleware.checkPermission('read', 'User'),
   *   userController.getUser
   * );
   * 
   * @example
   * // With custom subject getter
   * router.put('/articles/:id',
   *   CaslMiddleware.checkPermission('update', 'Article', (req) => ({
   *     id: req.params.id,
   *     author: req.user.id
   *   })),
   *   articleController.updateArticle
   * );
   */
  public static checkPermission(
    action: Actions,
    subject: Subjects,
    getSubject?: (req: Request) => any
  ) {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.ability) {
          throw AppError.InternalServerError('Ability not attached to request');
        }

        const subjectInstance = getSubject ? getSubject(req) : { id: req.params.id };

        if (!req.ability.can(action, subject, subjectInstance)) {
          throw new ForbiddenError(req.ability).setMessage(
            `Not authorized to ${action} ${subject}`
          );
        }

        next();
      } catch (error) {
        if (error instanceof ForbiddenError) {
          next(AppError.Forbidden(error.message));
        } else {
          next(error);
        }
      }
    };
  }

  /**
   * Filters response data based on user's read permissions
   * 
   * @static
   * @param {Subjects} subject - The subject type to filter (e.g., 'Post', 'User')
   * @param {string} [dataPath='data'] - Dot notation path to data in response object
   * @returns {Function} Express middleware function
   * 
   * @example
   * // Basic usage with default data path
   * router.get('/posts',
   *   CaslMiddleware.filterResponse('Post'),
   *   postController.getAllPosts
   * );
   * 
   * @example
   * // With nested data path
   * router.get('/dashboard',
   *   CaslMiddleware.filterResponse('Report', 'dashboard.reports'),
   *   dashboardController.getDashboard
   * );
   */
  public static filterResponse(subject: Subjects, dataPath: string = 'data') {
    return (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.ability) {
          throw AppError.InternalServerError('Ability not attached to request');
        }

        const originalSend = res.send.bind(res);
        
        res.send = (data: any): Response<any> => {
          try {
            const responseData = JSON.parse(JSON.stringify(data));
            const targetData = this.getProperty(responseData, dataPath);

            if (targetData) {
              if (Array.isArray(targetData)) {
                this.setProperty(
                  responseData,
                  dataPath,
                  targetData.filter((item: any) => 
                    req.ability?.can('read', subject, item)
                  )
                );
              } else if (req.ability?.can('read', subject, targetData)) {
                this.setProperty(responseData, dataPath, targetData);
              } else {
                this.setProperty(responseData, dataPath, null);
              }
            }

            return originalSend(responseData);
          } catch (error) {
            return originalSend(data);
          }
        };

        next();
      } catch (error) {
        next(error);
      }
    };
  }

  /**
   * Gets a nested property from an object using dot notation
   * 
   * @private
   * @static
   * @param {any} obj - The object to query
   * @param {string} path - Dot notation path (e.g., 'user.profile.name')
   * @returns {any} The value at the specified path or undefined
   */
  private static getProperty(obj: any, path: string): any {
    return path.split('.').reduce((o, p) => (o || {})[p], obj);
  }

  /**
   * Sets a nested property on an object using dot notation
   * 
   * @private
   * @static
   * @param {any} obj - The object to modify
   * @param {string} path - Dot notation path (e.g., 'user.profile.name')
   * @param {any} value - The value to set
   * @returns {any} The modified object
   */
  private static setProperty(obj: any, path: string, value: any): any {
    const parts = path.split('.');
    const last = parts.pop();
    if (!last) return obj;

    const newObj = { ...obj };
    let current = newObj;

    for (const part of parts) {
      current[part] = current[part] || {};
      current = current[part];
    }

    current[last] = value;
    return newObj;
  }
}

export default CaslAbilityMiddleware;