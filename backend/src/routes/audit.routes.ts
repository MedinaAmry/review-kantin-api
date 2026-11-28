import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validate } from '../middlewares/validate';
import { idParam, listQuery } from '../schemas/audit.schema';
import { getAuditLogs, getAuditLogById } from '../controllers/audit.controller';

const router = Router();

// Semua endpoint audit hanya untuk admin: tanpa token -> 401, bukan admin -> 403
router.use(authenticate, authorize('admin'));
router.get('/', validate({ query: listQuery }), getAuditLogs);
router.get('/:id', validate({ params: idParam }), getAuditLogById);

export default router;
