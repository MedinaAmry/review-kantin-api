import type { AuditMetadata } from '../api/audit';

export const formatDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('id-ID') : '-');

// Metadata bisa berupa objek JSON, teks biasa (data lama), atau null
export const asMetadataObject = (m: AuditMetadata): Record<string, unknown> | null =>
  m !== null && typeof m === 'object' && !Array.isArray(m) ? m : null;

// Warna lencana berdasarkan jenis aksi
export const actionClass = (action: string) => {
  if (action === 'LOGIN') return 'audit-login';
  if (action === 'LOGOUT') return 'audit-logout';
  if (action.startsWith('CREATE')) return 'audit-create';
  if (action.startsWith('UPDATE')) return 'audit-update';
  if (action.startsWith('DELETE')) return 'audit-delete';
  return '';
};
