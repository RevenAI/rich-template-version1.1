import express from 'express';
import registerBusiness from '@/controllers/business/RegisterBusiness.controller';

const registerBusinessRouter = express.Router();

// Route definitions - Note: This is public route, no authenticated middleware
registerBusinessRouter
  .post(
    '/register',
    registerBusiness.registerBusiness
  )

export default registerBusinessRouter;