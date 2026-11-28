/* =====================================================================
   TUGAS 5 - Skrip pengujian audit log (untuk bukti laporan)
   Jalankan BAGIAN DEMI BAGIAN (blok bagiannya lalu F5), jangan sekaligus.
   Screenshot hasil (tab Messages / Results) pada tiap bagian.
   ===================================================================== */
USE ReviewKantinDB;
GO

/* ---- A. Bukti catatan audit tersimpan di database ------------------- */
SELECT TOP 20 id, user_id, action, target_table, target_id, metadata, [timestamp]
FROM dbo.audit_logs
ORDER BY [timestamp] DESC, id DESC;
GO

/* ---- B. UPDATE langsung HARUS ditolak trigger (Msg 50010) ----------- */
UPDATE dbo.audit_logs SET action = 'DIUBAH_PAKSA' WHERE id = (SELECT MIN(id) FROM dbo.audit_logs);
GO

/* ---- C. DELETE langsung HARUS ditolak trigger (Msg 50010) ----------- */
DELETE FROM dbo.audit_logs WHERE id = (SELECT MIN(id) FROM dbo.audit_logs);
GO

/* ---- D. Bukti data tidak berubah setelah B dan C -------------------- */
SELECT COUNT(*) AS jumlah_baris,
       SUM(CASE WHEN action = 'DIUBAH_PAKSA' THEN 1 ELSE 0 END) AS baris_terubah
FROM dbo.audit_logs;
GO

/* ---- E. (Opsional) Sebagai user aplikasi: ditolak oleh PERMISSION ---- */
/* Butuh sql/03_user_aplikasi_hak_terbatas.sql sudah dijalankan.
   Nomor errornya berbeda: 229 (permission denied), bukan 50010 (trigger). */
EXECUTE AS USER = 'kantin_app';
BEGIN TRY
    UPDATE dbo.audit_logs SET action = 'DIUBAH_PAKSA' WHERE id = (SELECT MIN(id) FROM dbo.audit_logs);
END TRY
BEGIN CATCH
    SELECT USER_NAME() AS dijalankan_sebagai, ERROR_NUMBER() AS nomor_error, ERROR_MESSAGE() AS pesan;
END CATCH;
REVERT;
GO

/* ---- F. (Untuk uji "audit logout gagal") ---------------------------- */
/* 1) Jalankan baris RENAME pertama (audit_logs "rusak" sementara).
   2) Logout lewat Swagger/aplikasi: HARUS tetap 200 OK (error hanya tampil di console backend).
   3) Jalankan baris KEMBALIKAN (WAJIB, kalau tidak aplikasi error). */
-- EXEC sp_rename 'dbo.audit_logs', 'audit_logs_x';
-- EXEC sp_rename 'dbo.audit_logs_x', 'audit_logs';
GO
