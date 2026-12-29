import { Router } from 'express';
import { getSecurityActivity, getSecurityOverview } from '../controllers/securityController';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);
router.get('/overview', getSecurityOverview);
router.get('/activity', getSecurityActivity);

export default router;
