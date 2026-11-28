/* =====================================================================
   REVIEW KANTIN - Script pembuatan database (SQL Server)
   Struktur tabel mengikuti src/schema.ts (Drizzle) pada proyek.
   Aman dijalankan berulang kali: tidak menimpa data yang sudah ada.

   Cara pakai: buka file ini di SSMS, lalu tekan F5 (Execute).
   Isi:
     1. Database ReviewKantinDB
     2. 7 tabel: users, stalls, menu_items, reviews, likes, flags, audit_logs
     3. 4 akun uji (password semua akun: password123)
     4. Data contoh warung dan review (hanya jika tabel stalls masih kosong)
     5. Tugas 5: indeks + trigger append-only pada audit_logs
   ===================================================================== */

IF DB_ID(N'ReviewKantinDB') IS NULL
    CREATE DATABASE ReviewKantinDB;
GO

USE ReviewKantinDB;
GO

/* ---------------------------- 1. TABEL ---------------------------- */

IF OBJECT_ID(N'dbo.users', N'U') IS NULL
CREATE TABLE dbo.users (
    id            INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    name          VARCHAR(100)      NULL,
    email         VARCHAR(150)      NOT NULL,
    password_hash VARCHAR(255)      NOT NULL,
    role          VARCHAR(20)       NOT NULL,
    created_at    DATETIME          NULL CONSTRAINT DF_users_created_at DEFAULT GETDATE(),
    CONSTRAINT UQ_users_email UNIQUE (email)
);
GO

IF OBJECT_ID(N'dbo.stalls', N'U') IS NULL
CREATE TABLE dbo.stalls (
    id           INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    owner_id     INT               NOT NULL,
    name         VARCHAR(100)      NOT NULL,
    category     VARCHAR(50)       NULL,
    location     VARCHAR(100)      NULL,
    description  TEXT              NULL,
    avg_rating   DECIMAL(3,2)      NULL CONSTRAINT DF_stalls_avg_rating DEFAULT 0,
    review_count INT               NULL CONSTRAINT DF_stalls_review_count DEFAULT 0,
    created_at   DATETIME          NULL CONSTRAINT DF_stalls_created_at DEFAULT GETDATE(),
    CONSTRAINT FK_stalls_owner FOREIGN KEY (owner_id) REFERENCES dbo.users (id)
);
GO

IF OBJECT_ID(N'dbo.menu_items', N'U') IS NULL
CREATE TABLE dbo.menu_items (
    id           INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    stall_id     INT               NOT NULL,
    name         VARCHAR(100)      NOT NULL,
    price        INT               NOT NULL,
    is_available BIT               NULL CONSTRAINT DF_menu_items_is_available DEFAULT 1,
    CONSTRAINT FK_menu_items_stall FOREIGN KEY (stall_id) REFERENCES dbo.stalls (id)
);
GO

IF OBJECT_ID(N'dbo.reviews', N'U') IS NULL
CREATE TABLE dbo.reviews (
    id         INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    stall_id   INT               NOT NULL,
    user_id    INT               NOT NULL,
    rating     INT               NOT NULL,
    comment    TEXT              NULL,
    like_count INT               NULL CONSTRAINT DF_reviews_like_count DEFAULT 0,
    created_at DATETIME          NULL CONSTRAINT DF_reviews_created_at DEFAULT GETDATE(),
    updated_at DATETIME          NULL CONSTRAINT DF_reviews_updated_at DEFAULT GETDATE(),
    CONSTRAINT FK_reviews_stall FOREIGN KEY (stall_id) REFERENCES dbo.stalls (id),
    CONSTRAINT FK_reviews_user  FOREIGN KEY (user_id)  REFERENCES dbo.users (id)
);
GO

IF OBJECT_ID(N'dbo.likes', N'U') IS NULL
CREATE TABLE dbo.likes (
    id         INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    review_id  INT               NOT NULL,
    user_id    INT               NOT NULL,
    created_at DATETIME          NULL CONSTRAINT DF_likes_created_at DEFAULT GETDATE(),
    CONSTRAINT FK_likes_review FOREIGN KEY (review_id) REFERENCES dbo.reviews (id),
    CONSTRAINT FK_likes_user   FOREIGN KEY (user_id)   REFERENCES dbo.users (id)
);
GO

IF OBJECT_ID(N'dbo.flags', N'U') IS NULL
CREATE TABLE dbo.flags (
    id          INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    review_id   INT               NOT NULL,
    reported_by INT               NOT NULL,
    reason      VARCHAR(255)      NULL,
    status      VARCHAR(20)       NULL CONSTRAINT DF_flags_status DEFAULT 'pending',
    created_at  DATETIME          NULL CONSTRAINT DF_flags_created_at DEFAULT GETDATE(),
    CONSTRAINT FK_flags_review   FOREIGN KEY (review_id)   REFERENCES dbo.reviews (id),
    CONSTRAINT FK_flags_reporter FOREIGN KEY (reported_by) REFERENCES dbo.users (id)
);
GO

IF OBJECT_ID(N'dbo.audit_logs', N'U') IS NULL
CREATE TABLE dbo.audit_logs (
    id           INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    user_id      INT               NOT NULL,
    action       VARCHAR(50)       NOT NULL,
    target_table VARCHAR(50)       NOT NULL,
    target_id    INT               NOT NULL,
    metadata     TEXT              NULL,
    [timestamp]  DATETIME          NULL CONSTRAINT DF_audit_logs_timestamp DEFAULT GETDATE(),
    CONSTRAINT FK_audit_logs_user FOREIGN KEY (user_id) REFERENCES dbo.users (id)
);
GO

/* ------------------------ 2. AKUN UJI (seed) ----------------------- */
/* Password semua akun: password123 (disimpan sebagai hash bcrypt, sama
   seperti hasil scripts/seed.ts). */

DECLARE @hash VARCHAR(255) = '$2b$10$abcdefghijklmnopqrstuu0SYq8twpcthS10uxQ26rv0s3Obj8Ufu';

IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE email = 'admin@test.com')
    INSERT INTO dbo.users (name, email, password_hash, role) VALUES ('Admin Kantin',  'admin@test.com',    @hash, 'admin');
IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE email = 'owner1@test.com')
    INSERT INTO dbo.users (name, email, password_hash, role) VALUES ('Owner Satu',    'owner1@test.com',   @hash, 'owner');
IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE email = 'owner2@test.com')
    INSERT INTO dbo.users (name, email, password_hash, role) VALUES ('Owner Dua',     'owner2@test.com',   @hash, 'owner');
IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE email = 'customer@test.com')
    INSERT INTO dbo.users (name, email, password_hash, role) VALUES ('Customer Satu', 'customer@test.com', @hash, 'customer');
GO

/* ------------------- 3. DATA CONTOH (warung + review) -------------- */
/* Hanya diisi kalau tabel stalls masih kosong. */

IF NOT EXISTS (SELECT 1 FROM dbo.stalls)
BEGIN
    DECLARE @admin INT = (SELECT id FROM dbo.users WHERE email = 'admin@test.com');
    DECLARE @own1  INT = (SELECT id FROM dbo.users WHERE email = 'owner1@test.com');
    DECLARE @own2  INT = (SELECT id FROM dbo.users WHERE email = 'owner2@test.com');
    DECLARE @cust  INT = (SELECT id FROM dbo.users WHERE email = 'customer@test.com');

    INSERT INTO dbo.stalls (owner_id, name, category, location, description, avg_rating, review_count) VALUES
        (@own1, 'Warung Bu Siti',    'Makanan Berat', 'Kantin Utama',    'Masakan rumahan murah meriah', 4.50, 2),
        (@own2, 'Kedai Kopi Budi',   'Minuman',       'Kantin Utama',    'Kopi dan teh segar',           4.00, 1),
        (@own2, 'Bakso Pak Budi',    'Makanan Berat', 'Kantin Belakang', 'Bakso dan mie ayam',           3.00, 1),
        (@own1, 'Jajanan Bu Siti',   'Snack',         'Kantin Belakang', NULL,                           0,    0),
        (@own2, 'Es Teh Segar',      'Minuman',       'Kantin Fakultas', NULL,                           0,    0),
        (@own2, 'Warung Baru Edit',  'Snack',         'Kantin Utama',    'Sudah diperbarui',             0,    0),
        (@own2, 'Warung Baru',       'Snack',         'Kantin Utama',    'Kedai percobaan',              0,    0),
        (@own1, 'Diubah owner1',     'Snack',         NULL,              NULL,                           0,    0);

    DECLARE @s1 INT = (SELECT id FROM dbo.stalls WHERE name = 'Warung Bu Siti');
    DECLARE @s2 INT = (SELECT id FROM dbo.stalls WHERE name = 'Kedai Kopi Budi');
    DECLARE @s3 INT = (SELECT id FROM dbo.stalls WHERE name = 'Bakso Pak Budi');

    INSERT INTO dbo.reviews (stall_id, user_id, rating, comment) VALUES
        (@s1, @cust,  5, 'Masakannya enak dan murah, porsinya pas.'),
        (@s1, @admin, 4, 'Rasa konsisten, antrean agak panjang saat jam makan siang.'),
        (@s2, @cust,  4, 'Kopinya mantap, harga bersahabat.'),
        (@s3, @cust,  3, 'Baksonya lumayan, kuahnya bisa lebih gurih.');
END
GO

/* ------------- 4. TUGAS 5: AUDIT LOG APPEND-ONLY + INDEKS ----------- */
/* Struktur audit_logs sudah memadai: user_id, action, target_table, target_id,
   metadata (JSON: role, ip_address, user_agent, result), dan [timestamp] (= created_at).
   Yang ditambahkan: indeks untuk filter, dan trigger yang menolak UPDATE/DELETE. */

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_audit_logs_user_id' AND object_id = OBJECT_ID('dbo.audit_logs'))
    CREATE INDEX IX_audit_logs_user_id ON dbo.audit_logs (user_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_audit_logs_target_id' AND object_id = OBJECT_ID('dbo.audit_logs'))
    CREATE INDEX IX_audit_logs_target_id ON dbo.audit_logs (target_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_audit_logs_timestamp_id' AND object_id = OBJECT_ID('dbo.audit_logs'))
    CREATE INDEX IX_audit_logs_timestamp_id ON dbo.audit_logs ([timestamp] DESC, id DESC);
GO

CREATE OR ALTER TRIGGER dbo.TR_AUDIT_LOGS_AppendOnly
ON dbo.audit_logs
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    THROW 50010, 'AUDIT_LOGS bersifat append-only.', 1;
END;
GO

/* ----------------------------- 5. CEK ------------------------------ */
SELECT 'users' AS tabel, COUNT(*) AS jumlah FROM dbo.users
UNION ALL SELECT 'stalls',      COUNT(*) FROM dbo.stalls
UNION ALL SELECT 'menu_items',  COUNT(*) FROM dbo.menu_items
UNION ALL SELECT 'reviews',     COUNT(*) FROM dbo.reviews
UNION ALL SELECT 'likes',       COUNT(*) FROM dbo.likes
UNION ALL SELECT 'flags',       COUNT(*) FROM dbo.flags
UNION ALL SELECT 'audit_logs',  COUNT(*) FROM dbo.audit_logs;

SELECT id, owner_id, name, category, location FROM dbo.stalls ORDER BY id;
GO

/* =====================================================================
   OPSIONAL - User database khusus aplikasi (hak terbatas: audit_logs hanya
   INSERT dan SELECT). Jalankan sql/03_user_aplikasi_hak_terbatas.sql
   ===================================================================== */
