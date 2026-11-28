import { useEffect, useState } from 'react';
import axios from 'axios';
import { getAuditLog, type AuditLogItem } from '../api/audit';
import { parseApiError, type ApiErrorInfo } from '../api/errors';
import { EmptyState, ErrorState, Loading } from './Feedback';
import { actionClass, asMetadataObject, formatDateTime } from '../utils/audit';

// Modal detail: memanggil GET /api/audit-logs/:id lalu menampilkan metadata, ip_address, dan user_agent
export default function AuditDetailModal({ id, onClose }: { id: number; onClose: () => void }) {
  const [item, setItem] = useState<AuditLogItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiErrorInfo | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    setItem(null);
    getAuditLog(id, ctrl.signal)
      .then(setItem)
      .catch((e) => {
        if (axios.isCancel(e)) return;
        setError(parseApiError(e));
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [id, reloadKey]);

  // Tutup dengan tombol Esc
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const meta = item ? asMetadataObject(item.metadata) : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-wide" role="dialog" aria-modal="true" aria-label="Detail audit log" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Detail Audit Log #{id}</h3>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Tutup">
            ✕
          </button>
        </div>

        {loading && <Loading text="Memuat detail..." />}

        {error &&
          (error.status === 404 ? (
            <EmptyState icon="🕵️" title="Catatan audit tidak ditemukan" description={error.message} />
          ) : (
            <ErrorState title="Gagal memuat detail" message={error.message} onRetry={() => setReloadKey((k) => k + 1)} />
          ))}

        {item && (
          <>
            <dl className="info">
              <dt>Waktu</dt>
              <dd>{formatDateTime(item.createdAt)}</dd>
              <dt>Pengguna</dt>
              <dd>
                {item.userName ?? '-'} <span className="muted">({item.userEmail}, ID #{item.userId})</span>
              </dd>
              <dt>Aksi</dt>
              <dd>
                <span className={`badge ${actionClass(item.action)}`}>{item.action}</span>
              </dd>
              <dt>Target</dt>
              <dd>
                {item.targetTable} #{item.targetId}
              </dd>
            </dl>

            <h4 className="modal-sub">Informasi request</h4>
            <dl className="info">
              <dt>Role</dt>
              <dd>{meta?.role !== undefined ? String(meta.role) : '-'}</dd>
              <dt>Result</dt>
              <dd>{meta?.result !== undefined ? String(meta.result) : '-'}</dd>
              <dt>IP address</dt>
              <dd>{meta?.ip_address != null ? String(meta.ip_address) : '-'}</dd>
              <dt>User agent</dt>
              <dd className="break">{meta?.user_agent != null ? String(meta.user_agent) : '-'}</dd>
            </dl>

            <h4 className="modal-sub">Metadata (JSON)</h4>
            <pre className="json">
              {item.metadata === null ? 'Tidak ada metadata' : JSON.stringify(item.metadata, null, 2)}
            </pre>
          </>
        )}
      </div>
    </div>
  );
}
