import { Request, Response } from 'express';
import * as authService from '../services/auth.service';
import * as auditService from '../services/audit.service';
import { sendSuccess, sendError } from '../utils/response';

// Data dari HTTP request yang dicatat pada audit LOGIN/LOGOUT.
// (Hanya ip_address dan user_agent; JANGAN menyimpan password, token, atau cookie.)
const requestInfo = (req: Request) => ({
  ip_address: req.ip ?? null,
  user_agent: (req.get('user-agent') ?? '').slice(0, 255) || null,
});

export const register = async (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.validated.body;
    if (await authService.findByEmail(email)) {
      return sendError(res, 'Email sudah terdaftar', 409, [{ field: 'email', message: 'email sudah dipakai' }]);
    }
    const data = await authService.register(name, email, password);
    return sendSuccess(res, data, 201, 'Registrasi berhasil');
  } catch (err) {
    console.error(err);
    return sendError(res, 'Gagal registrasi', 500);
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.validated.body;
    const result = await authService.authenticate(email, password);

    // Email tidak terdaftar: tidak ada user id, sehingga tidak ada yang bisa diaudit
    if (result.outcome === 'unknown_user') {
      return sendError(res, 'Email atau password salah', 401);
    }

    const base = {
      userId: result.user.id,
      action: 'LOGIN',
      targetTable: 'USERS',
      targetId: result.user.id, // target_id berisi id user
    };

    if (result.outcome === 'bad_password') {
      // Percobaan login gagal untuk user yang ada tetap dicatat (result: failed)
      await auditService.recordAuditBestEffort({
        ...base,
        metadata: { role: result.user.role, ...requestInfo(req), result: 'failed' },
      });
      return sendError(res, 'Email atau password salah', 401);
    }

    // Best-effort: kalau audit gagal ditulis, login tetap berhasil
    await auditService.recordAuditBestEffort({
      ...base,
      metadata: { role: result.user.role, ...requestInfo(req), result: 'success' },
    });
    return sendSuccess(res, { token: result.token }, 200, 'Login berhasil');
  } catch (err) {
    console.error(err);
    return sendError(res, 'Gagal login', 500);
  }
};

// Logout: JWT bersifat stateless, jadi token dibuang oleh klien. Backend mencatat audit LOGOUT.
export const logout = async (req: Request, res: Response) => {
  // Best-effort: kegagalan menulis audit TIDAK menggagalkan logout
  await auditService.recordAuditBestEffort({
    userId: req.user!.id, // dari hasil autentikasi (token), bukan dari body
    action: 'LOGOUT',
    targetTable: 'USERS',
    targetId: req.user!.id,
    metadata: { role: req.user!.role, ...requestInfo(req), result: 'success' },
  });
  return sendSuccess(res, null, 200, 'Logout berhasil');
};

export const me = async (req: Request, res: Response) => {
  try {
    const u = await authService.findById(req.user!.id);
    if (!u) return sendError(res, 'User tidak ditemukan', 401);
    return sendSuccess(res, { id: u.id, name: u.name, email: u.email, role: u.role }, 200, 'Data user');
  } catch (err) {
    console.error(err);
    return sendError(res, 'Gagal mengambil data user', 500);
  }
};