import { and, asc, count, desc, eq, like } from 'drizzle-orm';
import { db } from '../db';
import { stalls, users } from '../schema';
import { insertAudit } from './audit.service';
import type { Role } from '../types/auth';

// Pelaku aksi (diambil dari hasil autentikasi, bukan dari body request)
export type Actor = { id: number; role: Role };

export type StallFilters = {
  category?: string;
  location?: string;
  search?: string;
};

export type StallInput = {
  name?: string;
  category?: string;
  location?: string;
  description?: string;
};

// Kolom yang boleh dipakai untuk mengurutkan
const sortColumns = {
  id: stalls.id,
  name: stalls.name,
  avgRating: stalls.avgRating,
  createdAt: stalls.createdAt,
};

const buildWhere = (filters: StallFilters) => {
  const conditions = [];
  if (filters.category) conditions.push(eq(stalls.category, filters.category));
  if (filters.location) conditions.push(like(stalls.location, `%${filters.location}%`));
  if (filters.search) conditions.push(like(stalls.name, `%${filters.search}%`));
  return conditions.length ? and(...conditions) : undefined;
};

export const getStalls = async (
  filters: StallFilters,
  page: number,
  limit: number,
  sortBy: string,
  order: string,
) => {
  const where = buildWhere(filters);
  const sortColumn = sortColumns[sortBy as keyof typeof sortColumns] ?? stalls.id;
  const direction = order === 'desc' ? desc : asc;

  const data = await db
    .select()
    .from(stalls)
    .where(where)
    .orderBy(direction(sortColumn))
    .offset((page - 1) * limit)
    .fetch(limit);

  const [row] = await db.select({ total: count() }).from(stalls).where(where);

  return { data, total: Number(row.total) };
};

export const getStallById = async (id: number) => {
  const rows = await db.select().from(stalls).where(eq(stalls.id, id));
  return rows[0];
};

export const ownerExists = async (ownerId: number) => {
  const rows = await db.select({ id: users.id }).from(users).where(eq(users.id, ownerId));
  return rows.length > 0;
};

// Semua mutasi di bawah menulis audit di TRANSAKSI YANG SAMA dengan perubahan datanya:
// kalau audit gagal ditulis, perubahan data ikut dibatalkan (rollback). Audit tidak
// pernah ditulis setelah commit.

export const createStall = async (
  input: {
    ownerId: number;
    name: string;
    category?: string;
    location?: string;
    description?: string;
  },
  actor: Actor,
) =>
  db.transaction(async (tx) => {
    await tx.insert(stalls).values({
      ownerId: input.ownerId,
      name: input.name,
      category: input.category,
      location: input.location,
      description: input.description,
    });

    // Ambil kedai yang baru dibuat (id terbesar milik owner ini)
    const rows = await tx
      .select()
      .from(stalls)
      .where(eq(stalls.ownerId, input.ownerId))
      .orderBy(desc(stalls.id))
      .offset(0)
      .fetch(1);
    const created = rows[0];

    await insertAudit(tx, {
      userId: actor.id,
      action: 'CREATE_STALL',
      targetTable: 'STALLS',
      targetId: created.id,
      metadata: { role: actor.role, name: created.name, category: created.category },
    });
    return created;
  });

const auditedFields = ['name', 'category', 'location', 'description'] as const;

export const updateStall = async (id: number, input: StallInput, actor: Actor) =>
  db.transaction(async (tx) => {
    const [before] = await tx.select().from(stalls).where(eq(stalls.id, id));
    if (!before) return undefined;

    const values: Record<string, unknown> = {};
    if (input.name !== undefined) values.name = input.name;
    if (input.category !== undefined) values.category = input.category;
    if (input.location !== undefined) values.location = input.location;
    if (input.description !== undefined) values.description = input.description;

    await tx.update(stalls).set(values).where(eq(stalls.id, id));
    const [after] = await tx.select().from(stalls).where(eq(stalls.id, id));

    // Catat field apa saja yang berubah (nilai lama -> nilai baru)
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const f of auditedFields) {
      if (input[f] !== undefined && before[f] !== after[f]) {
        changes[f] = { from: before[f], to: after[f] };
      }
    }

    await insertAudit(tx, {
      userId: actor.id,
      action: 'UPDATE_STALL',
      targetTable: 'STALLS',
      targetId: id,
      metadata: { role: actor.role, ownerId: before.ownerId, changes },
    });
    return after;
  });

export const deleteStall = async (id: number, actor: Actor) =>
  db.transaction(async (tx) => {
    const [before] = await tx.select().from(stalls).where(eq(stalls.id, id));
    await tx.delete(stalls).where(eq(stalls.id, id));

    await insertAudit(tx, {
      userId: actor.id,
      action: 'DELETE_STALL',
      targetTable: 'STALLS',
      targetId: id,
      metadata: { role: actor.role, name: before?.name, ownerId: before?.ownerId },
    });
  });
