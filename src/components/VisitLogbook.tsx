import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  Printer,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  type InstitutionProfile,
  KATEGORI_TAMU_LIST,
  UNIT_TUJUAN_LIST,
  type UserRole,
  VALIDATION_LIMITS,
  type VisitPrivateContact,
  type VisitRecord,
} from '../types';
import {
  downloadVisitsCsv,
  formatHariIniID,
  formatJamWIB,
  formatTanggalWIB,
  isSameDay,
  isWithinLastDays,
} from '../utils/formatters';

import type { SessionVisitReceipt } from './CheckInForm';

interface VisitLogbookProps {
  user: User | null;
  role: UserRole;
  visits: VisitRecord[];
  sessionVisits: SessionVisitReceipt[];
  institution: InstitutionProfile;
  loading: boolean;
  onRequestScrollToForm: () => void;
  onRequestLogin: () => void;
}

export const VisitLogbook: React.FC<VisitLogbookProps> = ({
  user,
  role,
  visits,
  sessionVisits,
  institution,
  loading,
  onRequestScrollToForm,
  onRequestLogin,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'berkunjung' | 'selesai'>('semua');
  const [unitFilter, setUnitFilter] = useState<string>('semua');
  const [kategoriFilter, setKategoriFilter] = useState<string>('semua');
  const [dateRangeFilter, setDateRangeFilter] = useState<'semua' | 'hari_ini' | '7_hari'>('semua');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [privateContacts, setPrivateContacts] = useState<Record<string, VisitPrivateContact | null>>({});
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);

  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Satisfaction Survey Modal State
  const [surveyTarget, setSurveyTarget] = useState<VisitRecord | null>(null);
  const [surveyRating, setSurveyRating] = useState<number>(5);
  const [surveyComment, setSurveyComment] = useState<string>('');
  const [submittingSurvey, setSubmittingSurvey] = useState<boolean>(false);
  const [surveySuccessMsg, setSurveySuccessMsg] = useState<string | null>(null);

  const isStaffOrAdmin = role === 'admin' || role === 'staff';

  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const today = new Date();
    return visits.filter((v) => {
      if (statusFilter !== 'semua' && v.status !== statusFilter) return false;
      if (unitFilter !== 'semua' && v.unitTujuan !== unitFilter) return false;
      if (kategoriFilter !== 'semua' && v.kategoriTamu !== kategoriFilter) return false;
      if (dateRangeFilter === 'hari_ini' && !isSameDay(v.createdAt, today)) return false;
      if (dateRangeFilter === '7_hari' && !isWithinLastDays(v.createdAt, 7)) return false;
      if (q) {
        const hay = `${v.kodeKunjungan} ${v.namaLengkap} ${v.asalInstansi} ${v.keperluan} ${v.unitTujuan} ${v.orangDituju || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visits, searchQuery, statusFilter, unitFilter, kategoriFilter, dateRangeFilter]);

  const handleToggleExpand = async (visit: VisitRecord) => {
    setActionError(null);
    if (expandedId === visit.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(visit.id);
    if (visit.hasPrivateContact && !(visit.id in privateContacts)) {
      setLoadingContactId(visit.id);
      const path = `visits/${visit.id}/private/contact`;
      try {
        const snap = await getDoc(doc(db, 'visits', visit.id, 'private', 'contact'));
        setPrivateContacts((prev) => ({
          ...prev,
          [visit.id]: snap.exists() ? (snap.data() as VisitPrivateContact) : null,
        }));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, path);
      } finally {
        setLoadingContactId(null);
      }
    }
  };

  const handleCheckOut = async (visit: VisitRecord) => {
    if (!user) return;
    setActionError(null);
    setBusyVisitId(visit.id);
    const path = `visits/${visit.id}`;
    try {
      const updatePayload: Record<string, unknown> = {
        status: 'selesai',
        checkedOutAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const draftNote = (noteDrafts[visit.id] ?? '').trim().slice(0, VALIDATION_LIMITS.catatanPetugas.max);
      if (isStaffOrAdmin && draftNote.length > 0) {
        updatePayload.catatanPetugas = draftNote;
      }
      await updateDoc(doc(db, 'visits', visit.id), updatePayload);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        setActionError('Gagal memperbarui status kunjungan. Pastikan Anda memiliki izin.');
      }
    } finally {
      setBusyVisitId(null);
    }
  };

  const handleSaveOfficerNote = async (visit: VisitRecord) => {
    if (!user || !isStaffOrAdmin) return;
    setActionError(null);
    setBusyVisitId(visit.id);
    const path = `visits/${visit.id}`;
    try {
      const draftNote = (noteDrafts[visit.id] ?? visit.catatanPetugas ?? '')
        .trim()
        .slice(0, VALIDATION_LIMITS.catatanPetugas.max);
      await updateDoc(doc(db, 'visits', visit.id), {
        catatanPetugas: draftNote,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        setActionError('Gagal menyimpan catatan petugas.');
      }
    } finally {
      setBusyVisitId(null);
    }
  };

  const handleDeleteVisit = async (visit: VisitRecord) => {
    if (!user || role !== 'admin') return;
    setActionError(null);
    setBusyVisitId(visit.id);
    try {
      if (visit.hasPrivateContact) {
        await deleteDoc(doc(db, 'visits', visit.id, 'private', 'contact'));
      }
      await deleteDoc(doc(db, 'visits', visit.id));
      if (expandedId === visit.id) setExpandedId(null);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `visits/${visit.id}`);
      } catch {
        setActionError('Gagal menghapus data kunjungan.');
      }
    } finally {
      setBusyVisitId(null);
    }
  };

  const handleSubmitSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !surveyTarget) return;
    setSubmittingSurvey(true);
    setActionError(null);
    const surveyId = `srv_${surveyTarget.id}`;
    const path = `surveys/${surveyId}`;
    try {
      await setDoc(doc(db, 'surveys', surveyId), {
        visitId: surveyTarget.id,
        rating: surveyRating,
        komentar: surveyComment.trim().slice(0, VALIDATION_LIMITS.komentarSurvey.max),
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
      });
      setSurveySuccessMsg(`Terima kasih atas penilaian untuk kunjungan ${surveyTarget.kodeKunjungan}.`);
      setSurveyTarget(null);
      setSurveyComment('');
      setSurveyRating(5);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        setActionError('Gagal mengirim survei kepuasan. Pastikan survei untuk kunjungan ini belum dikirim.');
      }
    } finally {
      setSubmittingSurvey(false);
    }
  };

  return (
    <div className="bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
      {/* Official Print-Only Header */}
      <div className="hidden print-only p-6 border-b-2 border-black mb-4">
        <p className="text-xs uppercase tracking-widest">{institution.subjudul}</p>
        <h2 className="text-xl font-bold mt-1">{institution.namaInstansi}</h2>
        <p className="text-xs mt-0.5">
          {institution.alamat} · Rekap Buku Tamu ({formatHariIniID()})
        </p>
      </div>

      {/* Toolbar Header */}
      <div className="p-6 border-b border-[#EBF0EC] no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-semibold text-[#14201B]">
              {isStaffOrAdmin ? 'Log Buku Tamu Puskesmas' : 'Riwayat Kunjungan Anda'}
            </h3>
            <p className="text-sm text-[#4A5B53] mt-1">
              {isStaffOrAdmin
                ? 'Pantau tamu yang sedang berkunjung, lakukan verifikasi selesai, dan ekspor laporan resmi.'
                : 'Daftar kunjungan yang Anda catatkan menggunakan akun terverifikasi.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => downloadVisitsCsv(filteredVisits)}
              disabled={filteredVisits.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={filteredVisits.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Rekap</span>
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mt-5 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, instansi, kode kunjungan, atau keperluan..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
            />
          </div>

          {/* Interactive Segmented Status Filter */}
          <div
            role="group"
            aria-label="Filter status kunjungan"
            className="inline-flex items-center gap-1 p-1 bg-[#EEF3F0] rounded-lg shrink-0"
          >
            {(['semua', 'berkunjung', 'selesai'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white text-[#14201B] shadow-xs'
                    : 'text-[#4A5B53] hover:text-[#14201B]'
                }`}
              >
                {st === 'semua' ? 'Semua' : st === 'berkunjung' ? 'Berkunjung' : 'Selesai'}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter rentang waktu"
            value={dateRangeFilter}
            onChange={(e) => setDateRangeFilter(e.target.value as 'semua' | 'hari_ini' | '7_hari')}
            className="px-3 py-2 text-xs font-medium bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
          >
            <option value="semua">Semua Tanggal</option>
            <option value="hari_ini">Hari Ini</option>
            <option value="7_hari">7 Hari Terakhir</option>
          </select>

          <select
            aria-label="Filter unit tujuan"
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] max-w-[200px]"
          >
            <option value="semua">Semua Unit Tujuan</option>
            {UNIT_TUJUAN_LIST.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter kategori tamu"
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] max-w-[190px]"
          >
            <option value="semua">Semua Kategori</option>
            {KATEGORI_TAMU_LIST.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>

        {actionError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {actionError}
          </div>
        )}

        {surveySuccessMsg && (
          <div className="mt-4 p-3 rounded-lg bg-[#EAF4EF] border border-[#BBD8C9] text-xs text-[#0D5C43]">
            {surveySuccessMsg}
          </div>
        )}
      </div>

      {/* Table / Data State */}
      {!user ? (
        <div className="p-6 sm:p-8 space-y-6">
          {sessionVisits.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-[#14201B] mb-3">
                Catatan Kunjungan yang Baru Anda Simpan
              </h4>
              <div className="overflow-x-auto border border-[#EBF0EC] rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EBF0EC] bg-[#F8FAF9] text-xs font-semibold text-[#4A5B53]">
                      <th className="py-2.5 px-4 whitespace-nowrap">Kode</th>
                      <th className="py-2.5 px-4">Nama & Instansi</th>
                      <th className="py-2.5 px-4">Unit Tujuan</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">Jml</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBF0EC] text-sm">
                    {sessionVisits.map((sv) => (
                      <tr key={sv.id}>
                        <td className="py-2.5 px-4 font-mono text-xs font-medium text-[#14201B] tabular-nums whitespace-nowrap">
                          {sv.kodeKunjungan}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[#14201B]">{sv.namaLengkap}</div>
                          <div className="text-xs text-[#61736B]">{sv.asalInstansi}</div>
                        </td>
                        <td className="py-2.5 px-4 text-[#14201B]">{sv.unitTujuan}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#14201B]">
                          {sv.jumlahTamu}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-xs font-medium text-[#0D5C43]">
                          Tercatat
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="py-6 text-center bg-[#F8FAF9] border border-[#EBF0EC] rounded-lg px-6">
            <p className="text-sm font-medium text-[#14201B]">
              Arsip Lengkap Buku Tamu Khusus Petugas Resepsionis
            </p>
            <p className="text-xs text-[#61736B] mt-1 max-w-lg mx-auto">
              Tamu dapat langsung mengisi formulir buku tamu di atas tanpa login. Petugas atau Admin Puskesmas dapat masuk menggunakan akun Google untuk mengelola seluruh daftar kunjungan, melihat kontak privat, dan mengunduh CSV.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onRequestScrollToForm}
                className="px-4 py-2 text-xs font-medium text-[#14201B] bg-white border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] transition-colors whitespace-nowrap shrink-0"
              >
                Isi Buku Tamu
              </button>
              <button
                type="button"
                onClick={onRequestLogin}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] transition-colors whitespace-nowrap shrink-0"
              >
                Masuk Petugas
              </button>
            </div>
          </div>
        </div>
      ) : loading ? (
        <div className="p-6 space-y-3" aria-busy="true">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-11 rounded-lg bg-[#F1F5F2] animate-pulse"
            />
          ))}
        </div>
      ) : filteredVisits.length === 0 ? (
        <div className="p-12 text-center">
          <p className="text-sm font-medium text-[#14201B]">
            {visits.length === 0
              ? 'Belum ada catatan kunjungan tamu'
              : 'Tidak ada kunjungan yang cocok dengan filter'}
          </p>
          <p className="text-xs text-[#61736B] mt-1">
            {visits.length === 0
              ? 'Mulai catat tamu yang datang melalui formulir buku tamu di atas.'
              : 'Ubah kata kunci pencarian atau setel ulang filter unit dan status.'}
          </p>
          {visits.length === 0 && (
            <button
              type="button"
              onClick={onRequestScrollToForm}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] transition-colors whitespace-nowrap shrink-0"
            >
              Catat Kunjungan Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EBF0EC] bg-[#F8FAF9] text-xs font-semibold text-[#4A5B53]">
                <th className="py-3 px-4 whitespace-nowrap">Kode & Waktu</th>
                <th className="py-3 px-4">Tamu & Instansi</th>
                <th className="py-3 px-4">Unit Tujuan</th>
                <th className="py-3 px-4">Keperluan</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Jml</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap no-print">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF0EC] text-sm">
              {filteredVisits.map((visit) => {
                const isExpanded = expandedId === visit.id;
                const contact = privateContacts[visit.id];
                const isBusy = busyVisitId === visit.id;

                return (
                  <React.Fragment key={visit.id}>
                    <tr className="hover:bg-[#F8FAF9] transition-colors">
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="font-mono text-xs font-medium text-[#14201B] tabular-nums">
                          {visit.kodeKunjungan}
                        </div>
                        <div className="text-xs text-[#61736B] font-mono tabular-nums mt-0.5">
                          {formatJamWIB(visit.createdAt)}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-[#14201B]">{visit.namaLengkap}</div>
                        <div className="text-xs text-[#61736B] mt-0.5">
                          {visit.asalInstansi} <span aria-hidden="true">·</span> {visit.kategoriTamu}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="text-[#14201B] font-medium">{visit.unitTujuan}</div>
                        {visit.orangDituju && (
                          <div className="text-xs text-[#61736B] mt-0.5">
                            Menemui: {visit.orangDituju}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top max-w-xs">
                        <p className="text-[#31413A] line-clamp-2">{visit.keperluan}</p>
                      </td>

                      <td className="py-3 px-4 align-top text-right font-mono tabular-nums text-[#14201B]">
                        {visit.jumlahTamu}
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        {visit.status === 'berkunjung' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Berkunjung</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D5C43]">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Selesai</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1.5">
                          {visit.status === 'berkunjung' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCheckOut(visit)}
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#0D5C43] rounded-md hover:bg-[#094331] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                            >
                              Selesai
                            </button>
                          )}
                          {visit.createdByUid === user.uid && (
                            <button
                              type="button"
                              onClick={() => {
                                setSurveyTarget(visit);
                                setSurveyRating(5);
                                setSurveyComment('');
                              }}
                              title="Beri Penilaian Pelayanan"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-md hover:bg-[#EEF3F0] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Star className="w-3.5 h-3.5 text-amber-600" />
                              <span>Nilai</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleExpand(visit)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#4A5B53] hover:text-[#14201B] border border-[#DCE5DF] rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detail</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#F8FAF9] no-print">
                        <td colSpan={7} className="px-6 py-5 border-t border-[#EBF0EC]">
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-sm">
                            <div>
                              <h4 className="text-xs font-semibold text-[#4A5B53] mb-2">
                                Rincian Waktu & Keperluan
                              </h4>
                              <p className="text-xs text-[#61736B]">
                                Masuk: <span className="font-mono text-[#14201B] tabular-nums">{formatTanggalWIB(visit.createdAt)}</span>
                              </p>
                              <p className="text-xs text-[#61736B] mt-1">
                                Keluar: <span className="font-mono text-[#14201B] tabular-nums">{visit.checkedOutAt ? formatTanggalWIB(visit.checkedOutAt) : 'Masih berada di lokasi'}</span>
                              </p>
                              <p className="text-xs text-[#31413A] mt-2 leading-relaxed">
                                {visit.keperluan}
                              </p>
                            </div>

                            <div>
                              <h4 className="text-xs font-semibold text-[#4A5B53] mb-2">
                                Kontak Privat Terisolasi
                              </h4>
                              {loadingContactId === visit.id ? (
                                <p className="text-xs text-[#61736B]">Memuat kontak terenkripsi...</p>
                              ) : contact ? (
                                <dl className="space-y-1 text-xs">
                                  <div>
                                    <dt className="inline text-[#61736B]">Telepon/WA: </dt>
                                    <dd className="inline font-mono text-[#14201B] tabular-nums">
                                      {contact.noTelepon || '-'}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="inline text-[#61736B]">Identitas: </dt>
                                    <dd className="inline text-[#14201B]">
                                      {contact.identitas || '-'}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="inline text-[#61736B]">Alamat: </dt>
                                    <dd className="inline text-[#14201B]">
                                      {contact.alamatLengkap || '-'}
                                    </dd>
                                  </div>
                                </dl>
                              ) : (
                                <p className="text-xs text-[#61736B]">Tidak ada data kontak privat.</p>
                              )}
                            </div>

                            <div>
                              <h4 className="text-xs font-semibold text-[#4A5B53] mb-2">
                                Catatan Petugas Resepsionis
                              </h4>
                              {isStaffOrAdmin && (visit.status === 'berkunjung' || role === 'admin') ? (
                                <div className="space-y-2">
                                  <textarea
                                    rows={2}
                                    maxLength={VALIDATION_LIMITS.catatanPetugas.max}
                                    value={noteDrafts[visit.id] ?? visit.catatanPetugas ?? ''}
                                    onChange={(e) =>
                                      setNoteDrafts((prev) => ({
                                        ...prev,
                                        [visit.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Tambahkan catatan tindak lanjut petugas..."
                                    className="w-full px-3 py-2 text-xs bg-white border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
                                  />
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleSaveOfficerNote(visit)}
                                      className="px-3 py-1.5 text-xs font-medium text-[#14201B] bg-white border border-[#CFDAD3] rounded-md hover:bg-[#EEF3F0] transition-colors"
                                    >
                                      Simpan Catatan
                                    </button>
                                    {role === 'admin' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDeleteVisit(visit)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>Hapus</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <p className="text-xs text-[#61736B]">
                                  {visit.catatanPetugas || 'Belum ada catatan petugas.'}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Survey Modal */}
      {surveyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="survey-modal-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 no-print"
        >
          <form
            onSubmit={handleSubmitSurvey}
            className="bg-white border border-[#DCE5DF] rounded-xl max-w-md w-full p-6"
          >
            <h3 id="survey-modal-title" className="text-lg font-semibold text-[#14201B]">
              Penilaian Layanan Tamu
            </h3>
            <p className="text-xs text-[#61736B] mt-1">
              Kunjungan {surveyTarget.kodeKunjungan} · {surveyTarget.unitTujuan}
            </p>

            <div className="mt-5">
              <span className="block text-xs font-medium text-[#14201B] mb-2">
                Tingkat Kepuasan Pelayanan
              </span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSurveyRating(star)}
                    className={`p-2 rounded-lg border transition-colors ${
                      star <= surveyRating
                        ? 'border-amber-300 bg-amber-50 text-amber-600'
                        : 'border-[#DCE5DF] bg-[#F8FAF9] text-[#86968E]'
                    }`}
                    aria-label={`Nilai ${star} bintang`}
                  >
                    <Star className="w-5 h-5 fill-current" />
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="surveyComment"
                className="block text-xs font-medium text-[#14201B] mb-1.5"
              >
                Kesan atau Saran (Opsional)
              </label>
              <textarea
                id="surveyComment"
                rows={3}
                maxLength={VALIDATION_LIMITS.komentarSurvey.max}
                value={surveyComment}
                onChange={(e) => setSurveyComment(e.target.value)}
                placeholder="Sampaikan masukan untuk peningkatan mutu pelayanan Puskesmas Kebonagung..."
                className="w-full px-3 py-2 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSurveyTarget(null)}
                className="px-4 py-2 text-xs font-medium text-[#4A5B53] hover:text-[#14201B] transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingSurvey}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] disabled:opacity-50 transition-colors"
              >
                {submittingSurvey ? 'Mengirim...' : 'Kirim Penilaian'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
