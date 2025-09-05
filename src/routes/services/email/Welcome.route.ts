import express from 'express';
import { sendWelcomeEmail } from '@/controllers/services/email/welcome.controller';
import { rateLimit } from '@/middlewares/global/rateLimit.middleware';
import { RATE_LIMIT_NAMES } from '@/config/rate-limit/rateLimit.constants';
//import isAuthenticated from '@/middlewares/global/isAuthenticated';

const emailRouter = express.Router();

emailRouter.post(
    '/welcome', 
    rateLimit(RATE_LIMIT_NAMES.TRANSACTIONAL_EMAIL), 
    sendWelcomeEmail
);

export default emailRouter;