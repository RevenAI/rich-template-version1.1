import { Request, Response, NextFunction } from 'express';
import { AppError } from '@/utils/tools/appError';
import { Schema } from 'joi';

export const validateRequest = (schema: {
  body?: Schema;
  params?: Schema;
  query?: Schema;
}) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const errors = [];
    
    if (schema.body) {
      const { error } = schema.body.validate(req.body);
      if (error) errors.push(error.details[0].message);
    }

    if (schema.params) {
      const { error } = schema.params.validate(req.params);
      if (error) errors.push(error.details[0].message);
    }

    if (schema.query) {
      const { error } = schema.query.validate(req.query);
      if (error) errors.push(error.details[0].message);
    }

    if (errors.length > 0) {
      throw AppError.UnprocessableEntity(errors.join(', '));
    }

    next();
  };
};