import { api } from './client';

// Metadata hasil parse JSON di backend. Untuk LOGIN/LOGOUT berisi role, ip_address, user_agent, result.
export type AuditMetadata = Record<string, unknown> | string | null;

export interface AuditLogItem {
  id: number;
  userId: number;
  userName: string | null; // dari JOIN tabel users
  userEmail: string; // dari JOIN tabel users
  action: string;
  targetTable: string;
  targetId: number;
  metadata: AuditMetadata;
  createdAt: string | null;
}

export interface AuditPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AuditQuery {
  page?: number;
  pageSize?: number;
  action?: string;
  targetTable?: string;
  targetId?: string;
  userId?: string;
  from?: string;
  to?: string;
}

// Bentuk respons audit: { status: 'success', data: ... } (berbeda dari endpoint lain)
interface AuditEnvelope<T> {
  status: 'success';
  data: T;
}

export const getAuditLogs = async (query: AuditQuery, signal?: AbortSignal) => {
  const params = Object.fromEntries(
    Object.entries(query).filter(([, v]) => v !== undefined && v !== ''),
  );
  const res = await api.get<AuditEnvelope<{ items: AuditLogItem[]; pagination: AuditPagination }>>(
    '/audit-logs',
    { params, signal },
  );
  return res.data.data;
};

export const getAuditLog = (id: number, signal?: AbortSignal) =>
  api.get<AuditEnvelope<AuditLogItem>>(`/audit-logs/${id}`, { signal }).then((r) => r.data.data);
