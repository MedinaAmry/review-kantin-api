import { and, count, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { db } from '../db';
import { auditLogs, users } from '../schema';

// ---------------------------------------------------------------
// MENULIS audit (append-only: hanya INSERT, tidak ada update/delete)
// ---------------------------------------------------------------

export type AuditEntry = {
  userId: number;
  action: string; // LOGIN, LOGOUT, atau <ACTION>_<ENTITY> seperti CREATE_STALL
  targetTable: string; // USERS, STALLS, REVIEWS
  targetId: number;
  metadata?: Record<string, unknown>; // JANGAN isi password, token, atau cookie
};

// Bisa berupa `db` biasa atau `tx` (transaksi), karena keduanya punya .insert()
type Executor = Pick<typeof db, 'insert'>;

export const insertAudit = async (executor: Executor, entry: AuditEntry) => {
  await executor.insert(auditLogs).values({
    userId: entry.userId,
    action: entry.action,
    targetTable: entry.targetTable,
    targetId: entry.targetId,
    metadata: JSON.stringify(entry.metadata ?? {}),
  });
};

// Untuk LOGIN dan LOGOUT: kalau gagal menulis audit, error hanya dicatat di
// console dan proses autentikasi TETAP berhasil (best-effort).
export const recordAuditBestEffort = async (entry: AuditEntry): Promise<boolean> => {
  try {
    await insertAudit(db, entry);
    return true;
  } catch (err) {
    console.error('[audit] gagal menulis audit (diabaikan):', entry.action, err);
    return false;
  }
};

// ---------------------------------------------------------------
// MEMBACA audit
// ---------------------------------------------------------------

export type AuditFilters = {
  action?: string;
  targetTable?: string;
  targetId?: number;
  userId?: number;
  from?: string; // YYYY-MM-DD, batas awal hari (inklusif)
  to?: string; // YYYY-MM-DD, batas akhir hari (inklusif)
};

// userName dan userEmail TIDAK disimpan di audit_logs; diambil dari tabel users lewat JOIN
const selectAudit = {
  id: auditLogs.id,
  userId: auditLogs.userId,
  userName: users.name,
  userEmail: users.email,
  action: auditLogs.action,
  targetTable: auditLogs.targetTable,
  targetId: auditLogs.targetId,
  metadata: auditLogs.metadata,
  createdAt: auditLogs.timestamp,
};

const parseMetadata = (raw: string | null) => {
  if (raw === null || raw === undefined || raw === '') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw; // data lama yang bukan JSON ditampilkan apa adanya
  }
};

const toItem = (row: any) => ({ ...row, metadata: parseMetadata(row.metadata) });

// Semua filter digabung dengan AND. Nilai selalu lewat parameter (bukan digabung ke string SQL).
const buildWhere = (f: AuditFilters) => {
  const conditions = [];
  if (f.action) conditions.push(eq(auditLogs.action, f.action));
  if (f.targetTable) conditions.push(eq(auditLogs.targetTable, f.targetTable));
  if (f.targetId !== undefined) conditions.push(eq(auditLogs.targetId, f.targetId));
  if (f.userId !== undefined) conditions.push(eq(auditLogs.userId, f.userId));
  // CONVERT(..., 23) = format ISO yyyy-mm-dd, aman dari pengaruh bahasa/format tanggal server
  if (f.from) conditions.push(gte(auditLogs.timestamp, sql`CONVERT(DATETIME, ${f.from}, 23)`));
  if (f.to) conditions.push(lt(auditLogs.timestamp, sql`DATEADD(DAY, 1, CONVERT(DATETIME, ${f.to}, 23))`));
  return conditions.length ? and(...conditions) : undefined;
};

export const listAuditLogs = async (filters: AuditFilters, page: number, pageSize: number) => {
  const where = buildWhere(filters);

  // Pagination dilakukan di database (OFFSET ... FETCH), urut created_at DESC lalu id DESC
  const rows = await db
    .select(selectAudit)
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.userId, users.id))
    .where(where)
    .orderBy(desc(auditLogs.timestamp), desc(auditLogs.id))
    .offset((page - 1) * pageSize)
    .fetch(pageSize);

  // Total dihitung dari baris yang lolos filter (bukan seluruh isi tabel)
  const [row] = await db.select({ total: count() }).from(auditLogs).where(where);
  const total = Number(row.total);

  return {
    items: rows.map(toItem),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
};

export const getAuditLogById = async (id: number) => {
  const rows = await db
    .select(selectAudit)
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.userId, users.id))
    .where(eq(auditLogs.id, id));
  return rows[0] ? toItem(rows[0]) : undefined;
};
