
import { Request, Response, NextFunction } from 'express';
import { AppError } from '@/utils/tools/appError';

export const requiresBusinessContext = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.businessContext?.id) {
    throw AppError.Unauthorized('Business context required');
  }
  next();
}; 