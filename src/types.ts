export const KATEGORI_TAMU_LIST = [
  'Masyarakat / Umum',
  'Dinas / Instansi Pemerintah',
  'Kader Kesehatan',
  'Mitra / Rekanan',
  'Media / Lainnya',
] as const;

export type KategoriTamu = (typeof KATEGORI_TAMU_LIST)[number];

export const UNIT_TUJUAN_LIST = [
  'Kepala Puskesmas',
  'Tata Usaha & Kepegawaian',
  'Loket Pendaftaran & Rekam Medis',
  'Poli Umum & Tindakan',
  'Poli KIA / KB',
  'Poli Gigi & Mulut',
  'Farmasi & Gudang Obat',
  'Laboratorium',
  'Promkes & Kesling',
  'Aula / Rapat',
] as const;

export type UnitTujuan = (typeof UNIT_TUJUAN_LIST)[number];

export type VisitStatus = 'berkunjung' | 'selesai';

export const VALIDATION_LIMITS = {
  kodeKunjungan: { min: 5, max: 32, pattern: /^[A-Z0-9-]+$/ },
  namaLengkap: { min: 2, max: 100 },
  asalInstansi: { min: 2, max: 120 },
  keperluan: { min: 3, max: 300 },
  orangDituju: { min: 0, max: 100 },
  jumlahTamu: { min: 1, max: 50 },
  catatanPetugas: { min: 0, max: 300 },
  noTelepon: { min: 0, max: 25 },
  alamatLengkap: { min: 0, max: 250 },
  identitas: { min: 0, max: 40 },
  komentarSurvey: { min: 0, max: 300 },
  staffNama: { min: 2, max: 100 },
  staffEmail: { min: 5, max: 120 },
  staffJabatan: { min: 2, max: 100 },
  passwordMin: 8,
  passwordMax: 128,
  instNama: { min: 2, max: 120 },
  instSubjudul: { min: 2, max: 120 },
  instAlamat: { min: 5, max: 250 },
  instJamLayanan: { min: 5, max: 250 },
  instLayananDarurat: { min: 0, max: 250 },
  instTelepon: { min: 0, max: 40 },
  instEmail: { min: 0, max: 120 },
} as const;

export interface AppUser {
  id: string;
  email: string;
  nama: string;
  jabatan: string;
  role: 'admin' | 'staff';
}

export interface VisitRecord {
  id: string;
  kodeKunjungan: string;
  namaLengkap: string;
  asalInstansi: string;
  kategoriTamu: KategoriTamu;
  unitTujuan: UnitTujuan;
  keperluan: string;
  orangDituju?: string;
  jumlahTamu: number;
  status: VisitStatus;
  catatanPetugas?: string;
  createdById: string;
  createdAt: string | null;
  updatedAt: string | null;
  checkedOutAt?: string | null;
  hasPrivateContact: boolean;
}

export interface VisitPrivateContact {
  noTelepon: string;
  alamatLengkap: string;
  identitas?: string;
  createdById: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SurveyRecord {
  id: string;
  visitId: string;
  rating: number;
  komentar: string;
  createdById: string;
  createdAt: string | null;
}

export interface StaffMember {
  id: string;
  nama: string;
  email: string;
  jabatan: string;
  role: 'admin' | 'staff';
  aktif: boolean;
  createdById: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface InstitutionProfile {
  namaInstansi: string;
  subjudul: string;
  alamat: string;
  jamLayanan: string;
  layananDarurat: string;
  telepon: string;
  email: string;
  updatedById?: string;
  updatedAt?: string | null;
}

export const DEFAULT_INSTITUTION_PROFILE: InstitutionProfile = {
  namaInstansi: 'UPTD Puskesmas Kebonagung',
  subjudul: 'Dinas Kesehatan Kabupaten Pacitan',
  alamat: 'Jl. Raya Kebonagung, Kec. Kebonagung, Kab. Pacitan, Jawa Timur 63561',
  jamLayanan: 'Senin–Kamis 07.30–14.00 · Jumat 07.30–11.30 · Sabtu 07.30–13.00 WIB',
  layananDarurat: 'UGD & Persalinan siaga 24 Jam · Tata Usaha melayani tamu kedinasan pada jam kerja.',
  telepon: '',
  email: 'kebonagung.tu@gmail.com',
};

export type UserRole = 'admin' | 'staff' | 'guest';
