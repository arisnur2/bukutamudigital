-- Migrasi Awal Database D1: Buku Tamu Digital UPTD Puskesmas Kebonagung Pacitan
-- Jalankan lokal : npx wrangler d1 migrations apply bukutamudigital --local
-- Jalankan remote: npx wrangler d1 migrations apply bukutamudigital --remote

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nama TEXT NOT NULL,
  jabatan TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
  password_hash TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  created_by_id TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY,
  kode_kunjungan TEXT NOT NULL UNIQUE,
  nama_lengkap TEXT NOT NULL,
  asal_instansi TEXT NOT NULL,
  kategori_tamu TEXT NOT NULL,
  unit_tujuan TEXT NOT NULL,
  keperluan TEXT NOT NULL,
  orang_dituju TEXT NOT NULL DEFAULT '',
  jumlah_tamu INTEGER NOT NULL DEFAULT 1 CHECK (jumlah_tamu >= 1 AND jumlah_tamu <= 50),
  status TEXT NOT NULL DEFAULT 'berkunjung' CHECK (status IN ('berkunjung', 'selesai')),
  catatan_petugas TEXT NOT NULL DEFAULT '',
  created_by_id TEXT NOT NULL DEFAULT 'public_kiosk',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  checked_out_at TEXT,
  has_private_contact INTEGER NOT NULL DEFAULT 0 CHECK (has_private_contact IN (0, 1))
);

CREATE TABLE IF NOT EXISTS visit_private_contacts (
  visit_id TEXT PRIMARY KEY REFERENCES visits(id) ON DELETE CASCADE,
  no_telepon TEXT NOT NULL DEFAULT '',
  alamat_lengkap TEXT NOT NULL DEFAULT '',
  identitas TEXT NOT NULL DEFAULT '',
  created_by_id TEXT NOT NULL DEFAULT 'public_kiosk',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS surveys (
  id TEXT PRIMARY KEY,
  visit_id TEXT NOT NULL UNIQUE REFERENCES visits(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  komentar TEXT NOT NULL DEFAULT '',
  created_by_id TEXT NOT NULL DEFAULT 'public_kiosk',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS institution_settings (
  id TEXT PRIMARY KEY CHECK (id = 'institution'),
  nama_instansi TEXT NOT NULL,
  subjudul TEXT NOT NULL,
  alamat TEXT NOT NULL,
  jam_layanan TEXT NOT NULL,
  layanan_darurat TEXT NOT NULL DEFAULT '',
  telepon TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  updated_by_id TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_visits_created_at ON visits(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visits_status ON visits(status);
CREATE INDEX IF NOT EXISTS idx_surveys_created_at ON surveys(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_role_aktif ON users(role, aktif);

INSERT OR IGNORE INTO institution_settings (
  id,
  nama_instansi,
  subjudul,
  alamat,
  jam_layanan,
  layanan_darurat,
  telepon,
  email,
  updated_by_id,
  updated_at
) VALUES (
  'institution',
  'UPTD Puskesmas Kebonagung',
  'Dinas Kesehatan Kabupaten Pacitan',
  'Jl. Raya Kebonagung, Kec. Kebonagung, Kab. Pacitan, Jawa Timur 63561',
  'Senin–Kamis 07.30–14.00 · Jumat 07.30–11.30 · Sabtu 07.30–13.00 WIB',
  'UGD & Persalinan siaga 24 Jam · Tata Usaha melayani tamu kedinasan pada jam kerja.',
  '',
  'kebonagung.tu@gmail.com',
  'system',
  '2026-01-01T00:00:00.000Z'
);
