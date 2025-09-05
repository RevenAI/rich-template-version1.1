import express from 'express';
import fetchBusiness from '@/controllers/business/FetchBusiness.controller';
import isAuthenticated from '@/middlewares/global/isAuthenticated';

const fetchBusinessRouter = express.Router();

// Protected routes (require authentication)
fetchBusinessRouter.use(isAuthenticated);

fetchBusinessRouter
  .get(
    '/',
    fetchBusiness.getAllBusinesses
  )
  .get(
    '/id/:id',
    fetchBusiness.getBusinessById
  )
  .get(
    '/slug/:slug',
    fetchBusiness.getBusinessBySlug
  );

fetchBusinessRouter
  .get(
    '/status/:identifier',
    fetchBusiness.getRegistrationStatus
  )
  .get(
    '/details/:id',
    fetchBusiness.getBusinessWithRegistrationDetails
  );

export default fetchBusinessRouter;
