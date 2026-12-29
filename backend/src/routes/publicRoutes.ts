import { Router } from 'express';
import {
  downloadPublicShare,
  getPublicShareInfo,
  verifyPublicShare,
} from '../controllers/shareController';
import { validateBody } from '../middleware/validate';
import { verifyShareLinkSchema } from '../validators/schemas';

const router = Router();

router.get('/share/:token', getPublicShareInfo);
router.post('/share/:token/verify', validateBody(verifyShareLinkSchema), verifyPublicShare);
router.get('/share/:token/download', downloadPublicShare);

export default router;
