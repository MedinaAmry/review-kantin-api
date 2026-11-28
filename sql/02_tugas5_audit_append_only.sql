/* =====================================================================
   TUGAS 5 - Audit log append-only (untuk database yang SUDAH ada)
   Aman dijalankan berulang kali. Jalankan di SSMS (F5).
   Kalau database dibuat dari 01_buat_database.sql, bagian ini sudah termasuk.
   ===================================================================== */

USE review_kantin;
GO

-- Indeks untuk mempercepat filter userId, targetId, dan urutan waktu
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_audit_logs_user_id' AND object_id = OBJECT_ID('dbo.audit_logs'))
    CREATE INDEX IX_audit_logs_user_id ON dbo.audit_logs (user_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_audit_logs_target_id' AND object_id = OBJECT_ID('dbo.audit_logs'))
    CREATE INDEX IX_audit_logs_target_id ON dbo.audit_logs (target_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_audit_logs_created_at_id' AND object_id = OBJECT_ID('dbo.audit_logs'))
    CREATE INDEX IX_audit_logs_timestamp_id ON dbo.audit_logs ([created_at] DESC, id DESC);
GO

-- Trigger: menolak UPDATE dan DELETE pada audit_logs (siapa pun penggunanya)
CREATE OR ALTER TRIGGER dbo.TR_AUDIT_LOGS_AppendOnly
ON dbo.audit_logs
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    THROW 50010, 'AUDIT_LOGS bersifat append-only.', 1;
END;
GO

-- Cek: trigger harus muncul di sini
SELECT name AS nama_trigger, is_instead_of_trigger, is_disabled
FROM sys.triggers
WHERE parent_id = OBJECT_ID('dbo.audit_logs');
GO
