import { Router } from 'express';
import multer from 'multer';
import { getEnv } from '../config/env';
import {
  downloadFile,
  getFileById,
  listFiles,
  permanentDeleteFile,
  renameFile,
  restoreFile,
  softDeleteFile,
  toggleStar,
  uploadFiles,
} from '../controllers/fileController';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { renameFileSchema } from '../validators/schemas';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: getEnv().MAX_FILE_SIZE,
    files: 10,
  },
});

router.use(requireAuth);

router.post('/upload', upload.array('files', 10), uploadFiles);
router.get('/', listFiles);
router.get('/:id', getFileById);
router.get('/:id/download', downloadFile);
router.patch('/:id/rename', validateBody(renameFileSchema), renameFile);
router.patch('/:id/star', toggleStar);
router.delete('/:id', softDeleteFile);
router.post('/:id/restore', restoreFile);
router.delete('/:id/permanent', permanentDeleteFile);

export default router;
