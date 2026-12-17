export const ALLOWED_ADMIN_EMAILS = [
  'kebonagung.tu@gmail.com',
  'arisnurhidayanto@gmail.com',
] as const;

export const KATEGORI_TAMU_LIST = [
  'Masyarakat / Umum',
  'Dinas / Instansi Pemerintah',
  'Kader Kesehatan',
  'Mitra / Rekanan',
  'Media / Lainnya',
] as const;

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

export const VALIDATION_LIMITS = {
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

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return (ALLOWED_ADMIN_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
}

export function cleanString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function isValidEmail(email: string): boolean {
  if (email.length < VALIDATION_LIMITS.staffEmail.min || email.length > VALIDATION_LIMITS.staffEmail.max) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validateVisitPayload(body: Record<string, unknown>) {
  const namaLengkap = cleanString(body.namaLengkap, VALIDATION_LIMITS.namaLengkap.max);
  const asalInstansi = cleanString(body.asalInstansi, VALIDATION_LIMITS.asalInstansi.max);
  const kategoriTamu = cleanString(body.kategoriTamu, 60);
  const unitTujuan = cleanString(body.unitTujuan, 80);
  const keperluan = cleanString(body.keperluan, VALIDATION_LIMITS.keperluan.max);
  const orangDituju = cleanString(body.orangDituju, VALIDATION_LIMITS.orangDituju.max);
  const noTelepon = cleanString(body.noTelepon, VALIDATION_LIMITS.noTelepon.max);
  const alamatLengkap = cleanString(body.alamatLengkap, VALIDATION_LIMITS.alamatLengkap.max);
  const identitas = cleanString(body.identitas, VALIDATION_LIMITS.identitas.max);

  const rawCount = Number(body.jumlahTamu);
  const jumlahTamu = Number.isFinite(rawCount)
    ? Math.trunc(rawCount)
    : 1;

  if (namaLengkap.length < VALIDATION_LIMITS.namaLengkap.min) {
    return { error: 'Nama lengkap wajib diisi minimal 2 karakter.' } as const;
  }
  if (asalInstansi.length < VALIDATION_LIMITS.asalInstansi.min) {
    return { error: 'Asal instansi atau desa wajib diisi minimal 2 karakter.' } as const;
  }
  if (!(KATEGORI_TAMU_LIST as readonly string[]).includes(kategoriTamu)) {
    return { error: 'Kategori tamu tidak valid.' } as const;
  }
  if (!(UNIT_TUJUAN_LIST as readonly string[]).includes(unitTujuan)) {
    return { error: 'Unit tujuan tidak valid.' } as const;
  }
  if (keperluan.length < VALIDATION_LIMITS.keperluan.min) {
    return { error: 'Keperluan kunjungan wajib diisi minimal 3 karakter.' } as const;
  }
  if (
    jumlahTamu < VALIDATION_LIMITS.jumlahTamu.min ||
    jumlahTamu > VALIDATION_LIMITS.jumlahTamu.max
  ) {
    return { error: 'Jumlah tamu harus antara 1 sampai 50 orang.' } as const;
  }

  return {
    data: {
      namaLengkap,
      asalInstansi,
      kategoriTamu,
      unitTujuan,
      keperluan,
      orangDituju,
      jumlahTamu,
      noTelepon,
      alamatLengkap,
      identitas,
    },
  } as const;
}

export function validateInstitutionPayload(body: Record<string, unknown>) {
  const namaInstansi = cleanString(body.namaInstansi, VALIDATION_LIMITS.instNama.max);
  const subjudul = cleanString(body.subjudul, VALIDATION_LIMITS.instSubjudul.max);
  const alamat = cleanString(body.alamat, VALIDATION_LIMITS.instAlamat.max);
  const jamLayanan = cleanString(body.jamLayanan, VALIDATION_LIMITS.instJamLayanan.max);
  const layananDarurat = cleanString(body.layananDarurat, VALIDATION_LIMITS.instLayananDarurat.max);
  const telepon = cleanString(body.telepon, VALIDATION_LIMITS.instTelepon.max);
  const email = cleanString(body.email, VALIDATION_LIMITS.instEmail.max);

  if (namaInstansi.length < VALIDATION_LIMITS.instNama.min) {
    return { error: 'Nama instansi minimal 2 karakter.' } as const;
  }
  if (subjudul.length < VALIDATION_LIMITS.instSubjudul.min) {
    return { error: 'Subjudul / instansi induk minimal 2 karakter.' } as const;
  }
  if (alamat.length < VALIDATION_LIMITS.instAlamat.min) {
    return { error: 'Alamat instansi minimal 5 karakter.' } as const;
  }
  if (jamLayanan.length < VALIDATION_LIMITS.instJamLayanan.min) {
    return { error: 'Jam layanan minimal 5 karakter.' } as const;
  }
  if (email.length > 0 && !isValidEmail(email)) {
    return { error: 'Format email resmi instansi tidak valid.' } as const;
  }

  return {
    data: {
      namaInstansi,
      subjudul,
      alamat,
      jamLayanan,
      layananDarurat,
      telepon,
      email,
    },
  } as const;
}
