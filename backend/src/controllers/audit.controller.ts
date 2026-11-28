import { Request, Response } from 'express';
import * as auditService from '../services/audit.service';
import { sendOk, sendError } from '../utils/response';

// GET /api/audit-logs  (query sudah divalidasi Zod di route)
export const getAuditLogs = async (req: Request, res: Response) => {
  try {
    const { page = 1, pageSize = 20, ...filters } = req.validated.query;
    const data = await auditService.listAuditLogs(filters, page, pageSize);
    return sendOk(res, data);
  } catch (err) {
    console.error(err);
    return sendError(res, 'Gagal mengambil data audit log', 500);
  }
};

// GET /api/audit-logs/:id
export const getAuditLogById = async (req: Request, res: Response) => {
  try {
    const item = await auditService.getAuditLogById(req.validated.params.id);
    if (!item) return sendError(res, 'Catatan audit tidak ditemukan', 404);
    return sendOk(res, item);
  } catch (err) {
    console.error(err);
    return sendError(res, 'Gagal mengambil data audit log', 500);
  }
};

// Catatan: tidak ada endpoint POST/PUT/DELETE untuk audit log.
// Audit hanya ditulis oleh backend (service lain), sehingga tidak bisa dipalsukan dari luar.
