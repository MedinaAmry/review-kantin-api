import { z } from 'zod';

const INT_MAX = 2147483647; // batas tipe INT di SQL Server

// Bilangan bulat positif (untuk id, targetId, userId). Menolak "abc", "0", "-1", "1.5", "1e3".
const positiveInt = (field: string) =>
  z.string({ message: `${field} harus berupa bilangan bulat positif` })
    .regex(/^[1-9]\d*$/, { message: `${field} harus berupa bilangan bulat positif`, abort: true })
    .transform(Number)
    .refine((n) => n <= INT_MAX, `${field} terlalu besar`);

// Bilangan bulat dalam rentang tertentu (untuk page dan pageSize)
const intInRange = (field: string, min: number, max: number) =>
  z.string({ message: `${field} harus berupa bilangan bulat` })
    .regex(/^-?\d+$/, { message: `${field} harus berupa bilangan bulat`, abort: true })
    .transform(Number)
    .refine((n) => n >= min, `${field} minimal ${min}`)
    .refine((n) => n <= max, `${field} maksimal ${max}`);

// Filter teks: maksimal 50 karakter, dicocokkan persis. Nilai kosong dianggap tanpa filter.
const textFilter = (field: string) =>
  z.string({ message: `${field} harus berupa teks` })
    .max(50, `${field} maksimal 50 karakter`)
    .transform((v) => (v === '' ? undefined : v))
    .optional();

// Tanggal YYYY-MM-DD yang benar-benar ada di kalender (tolak 2026-02-30, 2026-13-01, dst.)
const isRealDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1753) return false; // di bawah batas tipe DATETIME SQL Server
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
};
const dateParam = (field: string) =>
  z.string({ message: `${field} harus berformat YYYY-MM-DD` })
    .refine(isRealDate, `${field} harus berformat YYYY-MM-DD dan merupakan tanggal yang valid`);

const ALLOWED_QUERY = ['page', 'pageSize', 'action', 'targetTable', 'targetId', 'userId', 'from', 'to'];

export const idParam = z.object({ id: positiveInt('id') });

export const listQuery = z
  .looseObject({
    page: intInRange('page', 1, 1_000_000).optional(),
    pageSize: intInRange('pageSize', 1, 100).optional(),
    action: textFilter('action'),
    targetTable: textFilter('targetTable'),
    targetId: positiveInt('targetId').optional(),
    userId: positiveInt('userId').optional(),
    from: dateParam('from').optional(),
    to: dateParam('to').optional(),
  })
  .superRefine((q, ctx) => {
    // Parameter yang tidak dikenal ditolak 400
    for (const key of Object.keys(q)) {
      if (!ALLOWED_QUERY.includes(key)) {
        ctx.addIssue({ code: 'custom', path: [key], message: `parameter '${key}' tidak dikenal` });
      }
    }
    // Batas awal tidak boleh melewati batas akhir
    if (q.from && q.to && q.from > q.to) {
      ctx.addIssue({ code: 'custom', path: ['from'], message: 'from tidak boleh lebih besar dari to' });
    }
  });
