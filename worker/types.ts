export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SESSION_SECRET?: string;
  ADMIN_PASSCODE?: string;
}

export type StaffRole = 'admin' | 'staff';

export interface AuthUser {
  id: string;
  email: string;
  nama: string;
  jabatan: string;
  role: StaffRole;
}

export interface SessionClaims {
  sub: string;
  email: string;
  role: StaffRole;
  exp: number;
}

export interface UserRow {
  id: string;
  email: string;
  nama: string;
  jabatan: string;
  role: StaffRole;
  password_hash: string;
  aktif: number;
  created_by_id: string;
  created_at: string;
  updated_at: string;
}

export interface VisitRow {
  id: string;
  kode_kunjungan: string;
  nama_lengkap: string;
  asal_instansi: string;
  kategori_tamu: string;
  unit_tujuan: string;
  keperluan: string;
  orang_dituju: string;
  jumlah_tamu: number;
  status: 'berkunjung' | 'selesai';
  catatan_petugas: string;
  created_by_id: string;
  created_at: string;
  updated_at: string;
  checked_out_at: string | null;
  has_private_contact: number;
}

export interface VisitPrivateContactRow {
  visit_id: string;
  no_telepon: string;
  alamat_lengkap: string;
  identitas: string;
  created_by_id: string;
  created_at: string;
  updated_at: string;
}

export interface SurveyRow {
  id: string;
  visit_id: string;
  rating: number;
  komentar: string;
  created_by_id: string;
  created_at: string;
}

export interface InstitutionRow {
  id: string;
  nama_instansi: string;
  subjudul: string;
  alamat: string;
  jam_layanan: string;
  layanan_darurat: string;
  telepon: string;
  email: string;
  updated_by_id: string;
  updated_at: string;
}
