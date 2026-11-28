
import { and, count, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { db } from '../db';
import { auditLogs, users } from '../schema';

// ---------------------------------------------------------------
// MENULIS audit (append-only: hanya INSERT, tidak ada update/delete)
// ---------------------------------------------------------------

export type AuditEntry = {
  userId: number;
  action: string;
  targetTable: string;
  targetId: number;
  metadata?: Record<string, unknown>;
};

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
  from?: string;
  to?: string;
};

// Gunakan kolom created_at sesuai tabel AUDIT_LOGS di SQL Server
const selectAudit = {
  id: auditLogs.id,
  userId: auditLogs.userId,
  userName: users.name,
  userEmail: users.email,
  action: auditLogs.action,
  targetTable: auditLogs.targetTable,
  targetId: auditLogs.targetId,
  metadata: auditLogs.metadata,
  createdAt: auditLogs.createdAt,
};

const parseMetadata = (raw: string | null) => {
  if (raw === null || raw === undefined || raw === '') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
};

const toItem = (row: any) => ({
  ...row,
  metadata: parseMetadata(row.metadata),
});

const buildWhere = (f: AuditFilters) => {
  const conditions = [];

  if (f.action) conditions.push(eq(auditLogs.action, f.action));
  if (f.targetTable) conditions.push(eq(auditLogs.targetTable, f.targetTable));
  if (f.targetId !== undefined) conditions.push(eq(auditLogs.targetId, f.targetId));
  if (f.userId !== undefined) conditions.push(eq(auditLogs.userId, f.userId));

  if (f.from) {
    conditions.push(
      gte(auditLogs.createdAt, sql`CONVERT(DATETIME, ${f.from}, 23)`)
    );
  }

  if (f.to) {
    conditions.push(
      lt(
        auditLogs.createdAt,
        sql`DATEADD(DAY, 1, CONVERT(DATETIME, ${f.to}, 23))`
      )
    );
  }

  return conditions.length ? and(...conditions) : undefined;
};

export const listAuditLogs = async (
  filters: AuditFilters,
  page: number,
  pageSize: number
) => {
  const where = buildWhere(filters);

  const rows = await db
    .select(selectAudit)
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.userId, users.id))
    .where(where)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .offset((page - 1) * pageSize)
    .fetch(pageSize);

  const [row] = await db
    .select({ total: count() })
    .from(auditLogs)
    .where(where);

  const total = Number(row.total);

  return {
    items: rows.map(toItem),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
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
