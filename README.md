# Review Kantin

Sistem Review Kantin: **backend** REST API (Express + Drizzle + SQL Server) dan **frontend** React (TypeScript).
Mencakup CRUD warung, autentikasi JWT dengan role, serta **audit log append-only** (Tugas 5).

## Teknologi

| Bagian | Teknologi |
|---|---|
| Backend | Node.js, Express 5, TypeScript (tsx), Drizzle ORM, SQL Server, JWT, Zod |
| Frontend | React 18, TypeScript, Vite, React Router 6 |
| Integrasi HTTP | Axios (instance + interceptor JWT) |

## Struktur

```
review-kantin-api/
├── src/                 # backend Express (routes, controllers, services, schemas)
├── scripts/seed.ts      # seed akun uji
├── sql/                 # script SQL Server (database, trigger audit, hak akses, pengujian)
├── frontend/            # aplikasi React
└── .env.example
```

## Instalasi dan menjalankan

Prasyarat: Node.js 18+, SQL Server (dan SSMS), Git.

### 1. Database (SQL Server)

Di SSMS: **File > Open > File**, buka `sql/01_buat_database.sql`, lalu **F5**.
Script ini membuat database `ReviewKantinDB`, 7 tabel, 4 akun uji, data contoh, serta
trigger append-only untuk `audit_logs`.

| Script | Fungsi |
|---|---|
| `sql/01_buat_database.sql` | Database baru lengkap (tabel + akun uji + data contoh + trigger Tugas 5) |
| `sql/02_tugas5_audit_append_only.sql` | Khusus database yang SUDAH ada: tambah indeks + trigger append-only |
| `sql/03_user_aplikasi_hak_terbatas.sql` | Opsional: user aplikasi yang hanya boleh SELECT dan INSERT pada `audit_logs` |
| `sql/04_uji_audit_append_only.sql` | Skrip pengujian (bukti trigger menolak UPDATE/DELETE) |

### 2. Backend

```bash
npm install
cp .env.example .env        # lalu isi nilainya (lihat tabel di bawah)
npm run dev                 # http://localhost:3000  (Swagger: /docs)
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

## Konfigurasi environment

**Backend (`.env`)**

| Variabel | Keterangan |
|---|---|
| `PORT` | Port backend (default 3000) |
| `DB_SERVER`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Koneksi SQL Server (`DB_NAME=ReviewKantinDB`) |
| `JWT_SECRET` | Secret penanda JWT (string acak yang panjang) |
| `JWT_EXPIRES_IN` | Masa berlaku token, mis. `1d` |
| `CORS_ORIGIN` | Origin frontend yang diizinkan, default `http://localhost:5173` |

**Frontend (`frontend/.env`)**: `VITE_API_URL` (default `/api`, diteruskan Vite ke `http://localhost:3000`).

> `.env` tidak ikut di-commit. Hanya `.env.example` (tanpa nilai rahasia) yang ada di repository.

Kalau backend gagal tersambung ke SQL Server: pastikan mode login **SQL Server and Windows Authentication**
aktif, **TCP/IP** aktif di *SQL Server Configuration Manager* (port 1433), lalu restart service SQL Server.

## Akun uji

Password semua akun: `password123`.

| Email | Role |
|---|---|
| admin@test.com | admin |
| owner1@test.com | owner |
| owner2@test.com | owner |
| customer@test.com | customer |

## Endpoint utama

| Fitur | Endpoint | Akses |
|---|---|---|
| Registrasi / Login | `POST /api/auth/register`, `POST /api/auth/login` | publik |
| Info pengguna | `GET /api/auth/me` | login |
| Logout (audit `LOGOUT`) | `POST /api/auth/logout` | login |
| Warung | `GET /api/stalls[/:id]`, `POST`, `PUT /:id`, `DELETE /:id` | publik / owner, admin / admin |
| **Daftar audit log** | `GET /api/audit-logs` | **admin** |
| **Detail audit log** | `GET /api/audit-logs/:id` | **admin** |

## Tugas 5: Audit log

### Yang dicatat

| Aksi | Target | Isi `metadata` (JSON) |
|---|---|---|
| `LOGIN` (berhasil / gagal) | `USERS` + id user | `role`, `ip_address`, `user_agent`, `result` |
| `LOGOUT` | `USERS` + id user | `role`, `ip_address`, `user_agent`, `result` |
| `CREATE_STALL`, `UPDATE_STALL`, `DELETE_STALL` (bonus) | `STALLS` + id warung | `role`, data ringkas / perubahan field |
| `CREATE_REVIEW`, `DELETE_REVIEW` (bonus) | `REVIEWS` + id review | `role`, `stallId`, `rating` |

Password, token, dan cookie **tidak pernah** disimpan. Hanya `ip_address` dan `user_agent` (khusus LOGIN/LOGOUT).
`userName` dan `userEmail` tidak disimpan di `audit_logs`; keduanya diambil dari tabel `users` lewat JOIN saat data dibaca.

### Alur request sampai audit tersimpan

**Login / Logout (best-effort)**

1. Klien memanggil `POST /api/auth/login` (atau `POST /api/auth/logout` dengan token).
2. Middleware `authenticate` (logout) memverifikasi JWT; `userId` dan `role` berasal dari token, bukan dari body.
3. Controller mengambil `req.ip` dan header `User-Agent` dari HTTP request.
4. `recordAuditBestEffort()` melakukan `INSERT` ke `audit_logs`. Jika gagal, error hanya dicatat di console.
5. Respons login/logout tetap dikirim normal, sehingga kegagalan audit tidak menggagalkan autentikasi.

**Mutasi data (CREATE/UPDATE/DELETE stall, CREATE/DELETE review): satu transaksi**

1. Request lolos `authenticate`, `authorize`, dan validasi Zod.
2. Service membuka `db.transaction`.
3. Perubahan data dijalankan di dalam transaksi.
4. `insertAudit(tx, ...)` menulis audit **di transaksi yang sama** (bukan setelah commit).
5. Commit: data dan audit tersimpan bersama. Jika audit gagal, seluruh perubahan di-rollback.

**Membaca audit**: `GET /api/audit-logs` memakai `authenticate` (401) lalu `authorize('admin')` (403),
validasi query Zod (400), lalu query parameterized dengan `OFFSET ... FETCH` (pagination di database).

### Parameter `GET /api/audit-logs`

`page` (min 1, default 1), `pageSize` (1-100, default 20), `action` (maks 50, cocok persis),
`targetTable` (maks 50, cocok persis), `targetId` (bilangan bulat positif), `userId` (bilangan bulat positif),
`from` / `to` (`YYYY-MM-DD`, tanggal valid, inklusif). Semua filter digabung AND, `from` > `to` ditolak 400,
parameter tak dikenal ditolak 400. Urutan `created_at DESC, id DESC`.

Respons: `{ "status": "success", "data": { "items": [...], "pagination": { page, pageSize, total, totalPages } } }`.
Error memakai format Tugas 3: `{ status, message, errors: [{ field, message }] }`.

### Perlindungan database (append-only)

- Trigger `TR_AUDIT_LOGS_AppendOnly` (`INSTEAD OF UPDATE, DELETE`) menolak perubahan dengan error 50010.
- `sql/03_user_aplikasi_hak_terbatas.sql`: user aplikasi `kantin_app` di-`DENY UPDATE, DELETE` pada `audit_logs`.
- Aplikasi tidak menyediakan endpoint tulis audit; hanya backend yang menulis.

## Alur Git (feature branch, Pull Request, merge)

```bash
git checkout -b feature/tugas5-audit-log
git add .
git commit -m "Tugas 5: audit log (logout, detail, filter, append-only)"
git push -u origin feature/tugas5-audit-log
# Buka GitHub > Compare & pull request > Create pull request > Merge pull request
git checkout main && git pull
```
