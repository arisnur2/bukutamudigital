import type { Timestamp } from 'firebase/firestore';
import type { VisitRecord } from '../types';

export function formatTanggalWIB(ts?: Timestamp | null): string {
  if (!ts) return 'Baru saja';
  const date = ts.toDate();
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date) + ' WIB';
}

export function formatJamWIB(ts?: Timestamp | null): string {
  if (!ts) return '--:--';
  const date = ts.toDate();
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date) + ' WIB';
}

export function formatHariIniID(): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

export function generateVisitId(): string {
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `vst_${Date.now()}_${randomPart}`;
}

export function generateKodeKunjungan(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `PKM-${y}${m}${d}-${suffix}`;
}

export function isSameDay(ts: Timestamp | null | undefined, target: Date): boolean {
  if (!ts) return false;
  const d = ts.toDate();
  return (
    d.getFullYear() === target.getFullYear() &&
    d.getMonth() === target.getMonth() &&
    d.getDate() === target.getDate()
  );
}

export function isWithinLastDays(ts: Timestamp | null | undefined, days: number): boolean {
  if (!ts) return false;
  const now = Date.now();
  const ms = ts.toDate().getTime();
  return now - ms <= days * 24 * 60 * 60 * 1000;
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  const sanitized = str.replace(/"/g, '""').replace(/\r?\n/g, ' ');
  return `"${sanitized}"`;
}

export function downloadVisitsCsv(visits: VisitRecord[]): void {
  const headers = [
    'Kode Kunjungan',
    'Waktu Masuk',
    'Waktu Keluar',
    'Status',
    'Nama Lengkap',
    'Asal Instansi / Alamat',
    'Kategori Tamu',
    'Unit Tujuan',
    'Petugas / Pejabat Dituju',
    'Jumlah Tamu',
    'Keperluan',
    'Catatan Petugas',
  ];

  const rows = visits.map((v) => [
    escapeCsvCell(v.kodeKunjungan),
    escapeCsvCell(formatTanggalWIB(v.createdAt)),
    escapeCsvCell(v.checkedOutAt ? formatTanggalWIB(v.checkedOutAt) : '-'),
    escapeCsvCell(v.status === 'berkunjung' ? 'Sedang Berkunjung' : 'Selesai'),
    escapeCsvCell(v.namaLengkap),
    escapeCsvCell(v.asalInstansi),
    escapeCsvCell(v.kategoriTamu),
    escapeCsvCell(v.unitTujuan),
    escapeCsvCell(v.orangDituju || '-'),
    escapeCsvCell(v.jumlahTamu),
    escapeCsvCell(v.keperluan),
    escapeCsvCell(v.catatanPetugas || '-'),
  ]);

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `buku-tamu-puskesmas-kebonagung-${today}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
