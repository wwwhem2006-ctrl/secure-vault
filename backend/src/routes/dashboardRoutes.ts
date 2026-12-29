import { Router } from 'express';
import { getDashboardStats, getRecentDashboard } from '../controllers/dashboardController';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);
router.get('/stats', getDashboardStats);
router.get('/recent', getRecentDashboard);

export default router;
