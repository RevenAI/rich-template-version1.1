
import { NextFunction, Request, Response } from 'express';
import { AppError } from '@/utils/tools/appError';
import userTools from '@/utils/helpers/others/userTools.helper';

const isSystemAdmin = (req: Request, res: Response, next: NextFunction) => {
  try {
    // Ensure user exists on request (should be attached by isAuthenticated middleware)
    if (!req.user) {
      throw AppError.Unauthorized('User not authenticated');
    }

    // Check if user has system admin role
    if (!userTools.isAdmin(req.user?.role)) {
      throw AppError.Forbidden('Insufficient privileges. System admin access required');
    }

    next();
  } catch (error) {
    next(error);
  }
};

export default isSystemAdmin;