/* =====================================================================
   TUGAS 5 - User database khusus aplikasi (hak akses terbatas)
   Pada tabel lain : SELECT, INSERT, UPDATE, DELETE.
   Pada audit_logs : HANYA SELECT dan INSERT (UPDATE dan DELETE di-DENY).

   LANGKAH:
   1. Ganti GANTI_PASSWORD_KAMU_123! di bawah dengan password kamu sendiri.
   2. Jalankan (F5).
   3. Di file .env backend isi:  DB_USER=kantin_app   DB_PASSWORD=<password tadi>
   Catatan: user ini tidak punya hak DDL. Untuk drizzle-kit push, pakai akun admin SQL.
   ===================================================================== */

USE master;
GO
IF NOT EXISTS (SELECT 1 FROM sys.sql_logins WHERE name = 'kantin_app')
    CREATE LOGIN kantin_app WITH PASSWORD = 'GANTI_PASSWORD_KAMU_123!', CHECK_POLICY = OFF;
GO

USE ReviewKantinDB;
GO
IF DATABASE_PRINCIPAL_ID('kantin_app') IS NULL
    CREATE USER kantin_app FOR LOGIN kantin_app;
IF DATABASE_PRINCIPAL_ID('kantin_app_role') IS NULL
    CREATE ROLE kantin_app_role;
IF IS_ROLEMEMBER('kantin_app_role', 'kantin_app') <> 1
    ALTER ROLE kantin_app_role ADD MEMBER kantin_app;
GO

GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::dbo TO kantin_app_role;
DENY UPDATE, DELETE ON dbo.audit_logs TO kantin_app_role;
GO

-- Cek hak akses efektif user aplikasi pada audit_logs (1 = punya, 0 = tidak)
EXECUTE AS USER = 'kantin_app';
SELECT permission_name AS izin, HAS_PERMS_BY_NAME('dbo.audit_logs', 'OBJECT', permission_name) AS dimiliki
FROM (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) AS p(permission_name);
REVERT;
GO
