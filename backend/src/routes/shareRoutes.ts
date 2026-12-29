import { Router } from 'express';
import {
  createShareLink,
  getReceivedShares,
  getSentShares,
  getShareById,
  revokeShare,
  shareWithUser,
  updateSharePermissions,
} from '../controllers/shareController';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  createShareLinkSchema,
  shareWithUserSchema,
  updateSharePermissionsSchema,
} from '../validators/schemas';

const router = Router();

router.use(requireAuth);

router.post('/user', validateBody(shareWithUserSchema), shareWithUser);
router.post('/link', validateBody(createShareLinkSchema), createShareLink);
router.get('/sent', getSentShares);
router.get('/received', getReceivedShares);
router.get('/:id', getShareById);
router.patch('/:id/permissions', validateBody(updateSharePermissionsSchema), updateSharePermissions);
router.delete('/:id/revoke', revokeShare);

export default router;
