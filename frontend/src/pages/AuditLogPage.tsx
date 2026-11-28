import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { getAuditLogs, type AuditLogItem, type AuditPagination } from '../api/audit';
import { parseApiError } from '../api/errors';
import { EmptyState, ErrorState, Loading } from '../components/Feedback';
import Pagination from '../components/Pagination';
import AuditDetailModal from '../components/AuditDetailModal';
import { actionClass, asMetadataObject, formatDateTime } from '../utils/audit';

const PAGE_SIZES = [10, 20, 50];
const ACTIONS = ['LOGIN', 'LOGOUT', 'CREATE_STALL', 'UPDATE_STALL', 'DELETE_STALL', 'CREATE_REVIEW', 'DELETE_REVIEW'];
const TABLES = ['USERS', 'STALLS', 'REVIEWS'];
const FILTER_KEYS = ['userId', 'targetId', 'action', 'targetTable', 'from', 'to'] as const;
type FilterKey = (typeof FILTER_KEYS)[number];
type Filters = Record<FilterKey, string>;

const positiveInt = /^[1-9]\d*$/;

export default function AuditLogPage() {
  const [params, setParams] = useSearchParams();

  // Sumber kebenaran filter = URL (bisa di-share, tombol back berfungsi)
  const applied: Filters = {
    userId: params.get('userId') ?? '',
    targetId: params.get('targetId') ?? '',
    action: params.get('action') ?? '',
    targetTable: params.get('targetTable') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
  };
  const page = Math.max(1, Number(params.get('page')) || 1);
  const rawSize = Number(params.get('pageSize'));
  const pageSize = PAGE_SIZES.includes(rawSize) ? rawSize : 20;

  const [form, setForm] = useState<Filters>(applied);
  const [formErrors, setFormErrors] = useState<Partial<Filters>>({});
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [pagination, setPagination] = useState<AuditPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const appliedKey = FILTER_KEYS.map((k) => applied[k]).join('|');

  // Samakan isian form dengan URL (mis. setelah tombol Reset atau tombol back)
  useEffect(() => {
    setForm(applied);
    setFormErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedKey]);

  // Ambil data dari GET /api/audit-logs
  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    getAuditLogs({ ...applied, page, pageSize }, ctrl.signal)
      .then((d) => {
        setItems(d.items);
        setPagination(d.pagination);
      })
      .catch((e) => {
        if (axios.isCancel(e)) return;
        setItems([]);
        setPagination(null);
        const info = parseApiError(e);
        // Untuk error validasi (400), tampilkan pesan per-field dari backend
        const detail = Object.values(info.fieldErrors).join('; ');
        setError(detail || info.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedKey, page, pageSize, reloadKey]);

  const setParam = (key: string, value: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== 'page') next.delete('page');
      return next;
    });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    // Validasi sisi klien (backend tetap memvalidasi ulang)
    const errs: Partial<Filters> = {};
    if (form.userId && !positiveInt.test(form.userId)) errs.userId = 'Harus bilangan bulat positif';
    if (form.targetId && !positiveInt.test(form.targetId)) errs.targetId = 'Harus bilangan bulat positif';
    if (form.from && form.to && form.from > form.to) errs.from = 'Tanggal awal tidak boleh lebih besar dari tanggal akhir';
    setFormErrors(errs);
    if (Object.keys(errs).length) return;

    setParams((prev) => {
      const next = new URLSearchParams(prev);
      FILTER_KEYS.forEach((k) => {
        const v = form[k].trim();
        if (v) next.set(k, v);
        else next.delete(k);
      });
      next.delete('page');
      return next;
    });
    // Filter tidak berubah tapi tombol ditekan lagi: muat ulang
    if (FILTER_KEYS.every((k) => form[k].trim() === applied[k])) setReloadKey((k) => k + 1);
  };

  const filtersActive = FILTER_KEYS.some((k) => applied[k]);
  const resetFilters = () =>
    setParams((prev) => {
      const next = new URLSearchParams();
      const size = prev.get('pageSize');
      if (size) next.set('pageSize', size);
      return next;
    });

  const from = pagination && pagination.total > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const to = pagination ? from + items.length - (items.length ? 1 : 0) : 0;

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>Audit Log</h1>
          <p className="muted">Catatan aktivitas sistem (hanya admin). Data bersifat append-only dan tidak bisa diubah.</p>
        </div>
      </div>

      <form className="card audit-filters" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="f-userId">User ID</label>
          <input id="f-userId" inputMode="numeric" placeholder="mis. 1" value={form.userId}
            onChange={(e) => setForm({ ...form, userId: e.target.value })} />
          {formErrors.userId && <span className="field-error">{formErrors.userId}</span>}
        </div>
        <div className="field">
          <label htmlFor="f-targetId">Target ID</label>
          <input id="f-targetId" inputMode="numeric" placeholder="mis. 5" value={form.targetId}
            onChange={(e) => setForm({ ...form, targetId: e.target.value })} />
          {formErrors.targetId && <span className="field-error">{formErrors.targetId}</span>}
        </div>
        <div className="field">
          <label htmlFor="f-action">Aksi</label>
          <select id="f-action" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })}>
            <option value="">Semua aksi</option>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-table">Tabel target</label>
          <select id="f-table" value={form.targetTable} onChange={(e) => setForm({ ...form, targetTable: e.target.value })}>
            <option value="">Semua tabel</option>
            {TABLES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-from">Dari tanggal</label>
          <input id="f-from" type="date" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} />
          {formErrors.from && <span className="field-error">{formErrors.from}</span>}
        </div>
        <div className="field">
          <label htmlFor="f-to">Sampai tanggal</label>
          <input id="f-to" type="date" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
        </div>
        <div className="audit-filter-actions">
          <button type="submit" className="btn btn-primary">Terapkan filter</button>
          {filtersActive && (
            <button type="button" className="btn btn-ghost" onClick={resetFilters}>Reset</button>
          )}
        </div>
      </form>

      <div className="audit-toolbar">
        <span className="muted">
          {pagination ? `Menampilkan ${from}–${to} dari ${pagination.total} catatan` : ' '}
        </span>
        <label className="muted">
          Per halaman{' '}
          <select value={pageSize} onChange={(e) => setParam('pageSize', e.target.value === '20' ? '' : e.target.value)}>
            {PAGE_SIZES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>

      {loading ? (
        <Loading text="Memuat audit log..." />
      ) : error ? (
        <ErrorState title="Gagal memuat audit log" message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : items.length === 0 ? (
        filtersActive ? (
          <EmptyState icon="🔎" title="Tidak ada catatan" description="Tidak ada audit log yang cocok dengan filter kamu.">
            <button className="btn" onClick={resetFilters}>Reset filter</button>
          </EmptyState>
        ) : (
          <EmptyState icon="📜" title="Belum ada audit log" description="Catatan akan muncul setelah ada aktivitas login, logout, atau perubahan data." />
        )
      ) : (
        <>
          <div className="card table-card">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Waktu</th>
                    <th>Pengguna</th>
                    <th>Aksi</th>
                    <th>Target</th>
                    <th>Result</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const result = asMetadataObject(it.metadata)?.result;
                    return (
                      <tr key={it.id}>
                        <td>#{it.id}</td>
                        <td className="nowrap">{formatDateTime(it.createdAt)}</td>
                        <td>
                          <div>{it.userName ?? '-'}</div>
                          <div className="muted small">{it.userEmail} · ID {it.userId}</div>
                        </td>
                        <td><span className={`badge ${actionClass(it.action)}`}>{it.action}</span></td>
                        <td className="nowrap">{it.targetTable} #{it.targetId}</td>
                        <td>
                          {result === undefined ? (
                            <span className="muted">-</span>
                          ) : (
                            <span className={`badge ${result === 'success' ? 'audit-ok' : 'audit-fail'}`}>{String(result)}</span>
                          )}
                        </td>
                        <td>
                          <button className="btn" onClick={() => setSelectedId(it.id)}>Detail</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {pagination && (
            <Pagination
              meta={{ page: pagination.page, limit: pagination.pageSize, total: pagination.total, totalPages: pagination.totalPages }}
              onChange={(p) => {
                setParam('page', p > 1 ? String(p) : '');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}
        </>
      )}

      {selectedId !== null && <AuditDetailModal id={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
