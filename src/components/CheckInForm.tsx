import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Lock,
  MapPin,
  Phone,
  Save,
  Star,
  User as UserIcon,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  KATEGORI_TAMU_LIST,
  type KategoriTamu,
  UNIT_TUJUAN_LIST,
  type UnitTujuan,
  VALIDATION_LIMITS,
} from '../types';
import { generateKodeKunjungan, generateVisitId } from '../utils/formatters';

export interface SessionVisitReceipt {
  id: string;
  kodeKunjungan: string;
  namaLengkap: string;
  asalInstansi: string;
  kategoriTamu: KategoriTamu;
  unitTujuan: UnitTujuan;
  keperluan: string;
  orangDituju?: string;
  jumlahTamu: number;
  createdAtIso: string;
  creatorUid: string;
}

interface CheckInFormProps {
  user: User | null;
  onSuccessVisit?: (receipt: SessionVisitReceipt) => void;
}

export const CheckInForm: React.FC<CheckInFormProps> = ({
  user,
  onSuccessVisit,
}) => {
  const [namaLengkap, setNamaLengkap] = useState('');
  const [asalInstansi, setAsalInstansi] = useState('');
  const [kategoriTamu, setKategoriTamu] = useState<KategoriTamu>('Masyarakat / Umum');
  const [unitTujuan, setUnitTujuan] = useState<UnitTujuan>('Tata Usaha & Kepegawaian');
  const [orangDituju, setOrangDituju] = useState('');
  const [jumlahTamu, setJumlahTamu] = useState<number>(1);
  const [keperluan, setKeperluan] = useState('');

  const [showContactFields, setShowContactFields] = useState(true);
  const [noTelepon, setNoTelepon] = useState('');
  const [alamatLengkap, setAlamatLengkap] = useState('');
  const [identitas, setIdentitas] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SessionVisitReceipt | null>(null);

  const [rating, setRating] = useState<number>(5);
  const [komentar, setKomentar] = useState<string>('');
  const [surveySent, setSurveySent] = useState<boolean>(false);
  const [sendingSurvey, setSendingSurvey] = useState<boolean>(false);

  const handleReset = () => {
    setNamaLengkap('');
    setAsalInstansi('');
    setKategoriTamu('Masyarakat / Umum');
    setUnitTujuan('Tata Usaha & Kepegawaian');
    setOrangDituju('');
    setJumlahTamu(1);
    setKeperluan('');
    setNoTelepon('');
    setAlamatLengkap('');
    setIdentitas('');
    setErrorMsg(null);
    setReceipt(null);
    setRating(5);
    setKomentar('');
    setSurveySent(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanNama = namaLengkap.trim().slice(0, VALIDATION_LIMITS.namaLengkap.max);
    const cleanInstansi = asalInstansi.trim().slice(0, VALIDATION_LIMITS.asalInstansi.max);
    const cleanKeperluan = keperluan.trim().slice(0, VALIDATION_LIMITS.keperluan.max);
    const cleanOrang = orangDituju.trim().slice(0, VALIDATION_LIMITS.orangDituju.max);
    const cleanTelp = noTelepon.trim().slice(0, VALIDATION_LIMITS.noTelepon.max);
    const cleanAlamat = alamatLengkap.trim().slice(0, VALIDATION_LIMITS.alamatLengkap.max);
    const cleanIdentitas = identitas.trim().slice(0, VALIDATION_LIMITS.identitas.max);
    const count = Math.min(
      VALIDATION_LIMITS.jumlahTamu.max,
      Math.max(VALIDATION_LIMITS.jumlahTamu.min, Math.trunc(Number(jumlahTamu) || 1))
    );

    if (cleanNama.length < VALIDATION_LIMITS.namaLengkap.min) {
      setErrorMsg('Nama lengkap wajib diisi minimal 2 karakter.');
      return;
    }
    if (cleanInstansi.length < VALIDATION_LIMITS.asalInstansi.min) {
      setErrorMsg('Asal instansi atau desa/alamat singkat wajib diisi minimal 2 karakter.');
      return;
    }
    if (cleanKeperluan.length < VALIDATION_LIMITS.keperluan.min) {
      setErrorMsg('Keperluan kunjungan wajib diisi minimal 3 karakter.');
      return;
    }

    const creatorUid = user && user.emailVerified ? user.uid : 'public_kiosk';
    const visitId = generateVisitId();
    const kodeKunjungan = generateKodeKunjungan();

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const visitRef = doc(db, 'visits', visitId);
      const privateRef = doc(db, 'visits', visitId, 'private', 'contact');

      const visitPayload: Record<string, unknown> = {
        kodeKunjungan,
        namaLengkap: cleanNama,
        asalInstansi: cleanInstansi,
        kategoriTamu,
        unitTujuan,
        keperluan: cleanKeperluan,
        jumlahTamu: count,
        status: 'berkunjung',
        createdByUid: creatorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        hasPrivateContact: true,
      };

      if (cleanOrang.length > 0) {
        visitPayload.orangDituju = cleanOrang;
      }

      const privatePayload: Record<string, unknown> = {
        noTelepon: cleanTelp,
        alamatLengkap: cleanAlamat,
        createdByUid: creatorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (cleanIdentitas.length > 0) {
        privatePayload.identitas = cleanIdentitas;
      }

      batch.set(visitRef, visitPayload);
      batch.set(privateRef, privatePayload);

      await batch.commit();

      const newReceipt: SessionVisitReceipt = {
        id: visitId,
        kodeKunjungan,
        namaLengkap: cleanNama,
        asalInstansi: cleanInstansi,
        kategoriTamu,
        unitTujuan,
        keperluan: cleanKeperluan,
        orangDituju: cleanOrang || undefined,
        jumlahTamu: count,
        createdAtIso: new Date().toISOString(),
        creatorUid,
      };

      setReceipt(newReceipt);
      onSuccessVisit?.(newReceipt);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, `visits/${visitId}`);
      } catch {
        setErrorMsg(
          'Gagal menyimpan catatan kunjungan ke server. Periksa kembali isian Anda dan koneksi internet.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendQuickSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receipt || surveySent) return;
    setSendingSurvey(true);
    const surveyId = `srv_${receipt.id}`;
    try {
      await setDoc(doc(db, 'surveys', surveyId), {
        visitId: receipt.id,
        rating,
        komentar: komentar.trim().slice(0, VALIDATION_LIMITS.komentarSurvey.max),
        createdByUid: receipt.creatorUid,
        createdAt: serverTimestamp(),
      });
      setSurveySent(true);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, `surveys/${surveyId}`);
      } catch {
        setErrorMsg('Gagal mengirim penilaian layanan.');
      }
    } finally {
      setSendingSurvey(false);
    }
  };

  return (
    <AnimatePresence mode="wait">
      {receipt ? (
        <motion.div
          key="receipt"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-[#D4E1D9] rounded-2xl overflow-hidden shadow-[0_14px_34px_-16px_rgba(13,92,67,0.12)]"
        >
          <div className="h-1.5 bg-gradient-to-r from-[#0D5C43] via-[#1B7A5A] to-[#C59B27]" />

          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#EBF0EC]">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-[#EAF4EF] text-[#0D5C43] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#0D5C43]">
                    Kartu Bukti Kunjungan
                  </p>
                  <h3 className="text-xl font-semibold text-[#14201B] mt-0.5">
                    Data Kunjungan Tersimpan
                  </h3>
                  <p className="text-sm text-[#4A5B53] mt-1">
                    Terima kasih telah mengisi buku tamu. Silakan menuju unit layanan yang dituju.
                  </p>
                </div>
              </div>

              <div className="bg-[#F6F9F7] border border-[#DCE5DF] rounded-xl px-4 py-2.5 text-right">
                <span className="block text-[11px] text-[#61736B]">Nomor Registrasi</span>
                <span className="font-mono text-sm font-semibold text-[#0D5C43] tabular-nums">
                  {receipt.kodeKunjungan}
                </span>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 py-6 border-b border-[#EBF0EC] text-sm">
              <div>
                <dt className="text-xs text-[#61736B]">Nama Tamu</dt>
                <dd className="mt-1 font-semibold text-[#14201B]">{receipt.namaLengkap}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#61736B]">Asal Instansi / Desa</dt>
                <dd className="mt-1 font-medium text-[#14201B]">{receipt.asalInstansi}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#61736B]">Unit Tujuan</dt>
                <dd className="mt-1 font-semibold text-[#0D5C43]">{receipt.unitTujuan}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#61736B]">Jumlah Rombongan</dt>
                <dd className="mt-1 font-mono tabular-nums text-[#14201B]">
                  {receipt.jumlahTamu} orang
                </dd>
              </div>
            </dl>

            {/* Optional Quick Survey */}
            <div className="py-5 border-b border-[#EBF0EC]">
              {surveySent ? (
                <p className="text-xs font-medium text-[#0D5C43]">
                  Terima kasih atas penilaian pelayanan resepsionis Puskesmas Kebonagung.
                </p>
              ) : (
                <form
                  onSubmit={handleSendQuickSurvey}
                  className="flex flex-col md:flex-row md:items-end gap-4"
                >
                  <div>
                    <span className="block text-xs font-medium text-[#14201B] mb-1.5">
                      Penilaian Pelayanan Resepsionis (Opsional)
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          aria-label={`Nilai ${star} bintang`}
                          className={`p-1.5 rounded-lg border transition-colors ${
                            star <= rating
                              ? 'border-amber-300 bg-amber-50 text-amber-500'
                              : 'border-[#DCE5DF] bg-[#F8FAF9] text-[#86968E]'
                          }`}
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1">
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.komentarSurvey.max}
                      value={komentar}
                      onChange={(e) => setKomentar(e.target.value)}
                      placeholder="Kesan atau saran singkat (opsional)..."
                      className="w-full px-3.5 py-2 text-xs bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sendingSurvey}
                    className="px-4 py-2 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {sendingSurvey ? 'Mengirim...' : 'Kirim Penilaian'}
                  </button>
                </form>
              )}
            </div>

            <div className="pt-6 flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-[#61736B]">
                Tunjukkan nomor registrasi di atas kepada petugas bila diperlukan.
              </p>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D5C43] rounded-xl hover:bg-[#094331] active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>Isi Buku Tamu Lagi</span>
              </button>
            </div>
          </div>
        </motion.div>
      ) : (
        <motion.form
          key="form"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onSubmit={handleSubmit}
          className="bg-white border border-[#D4E1D9] rounded-2xl overflow-hidden shadow-[0_14px_34px_-16px_rgba(13,92,67,0.1)]"
          noValidate
        >
          {/* Thin architectural emerald & gold accent line */}
          <div className="h-1.5 bg-gradient-to-r from-[#0D5C43] via-[#1B7A5A] to-[#C59B27]" />

          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#EBF0EC]">
              <div>
                <h2 className="text-xl font-semibold text-[#14201B]">
                  Formulir Kunjungan Tamu
                </h2>
                <p className="text-xs sm:text-sm text-[#4A5B53] mt-1">
                  Lengkapi identitas singkat Anda di bawah ini, lalu tekan tombol Simpan.
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#0D5C43] font-medium">
                <Lock className="w-3.5 h-3.5" />
                <span>Kontak privat terlindungi</span>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800"
              >
                {errorMsg}
              </div>
            )}

            {/* Interactive Category Selector */}
            <div className="mt-6">
              <span className="block text-xs font-semibold text-[#14201B] mb-2">
                Kategori Tamu <span className="text-red-600">*</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {KATEGORI_TAMU_LIST.map((kat) => {
                  const active = kategoriTamu === kat;
                  return (
                    <button
                      key={kat}
                      type="button"
                      onClick={() => setKategoriTamu(kat)}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#0D5C43] text-white border-[#0D5C43] shadow-xs'
                          : 'bg-[#F8FAF9] text-[#31413A] border-[#D4E1D9] hover:border-[#0D5C43]/50 hover:bg-[#EEF4F0]'
                      }`}
                    >
                      {kat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
              <div>
                <label
                  htmlFor="namaLengkap"
                  className="block text-xs font-semibold text-[#14201B] mb-1.5"
                >
                  Nama Lengkap <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#61736B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="namaLengkap"
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.namaLengkap.max}
                    value={namaLengkap}
                    onChange={(e) => setNamaLengkap(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="asalInstansi"
                  className="block text-xs font-semibold text-[#14201B] mb-1.5"
                >
                  Asal Instansi / Desa <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-[#61736B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="asalInstansi"
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.asalInstansi.max}
                    value={asalInstansi}
                    onChange={(e) => setAsalInstansi(e.target.value)}
                    placeholder="Contoh: Dinkes Kab. Pacitan / Desa Ketepung"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="unitTujuan"
                  className="block text-xs font-semibold text-[#14201B] mb-1.5"
                >
                  Unit / Poli Tujuan <span className="text-red-600">*</span>
                </label>
                <select
                  id="unitTujuan"
                  value={unitTujuan}
                  onChange={(e) => setUnitTujuan(e.target.value as UnitTujuan)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors"
                >
                  {UNIT_TUJUAN_LIST.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label
                    htmlFor="orangDituju"
                    className="block text-xs font-semibold text-[#14201B] mb-1.5"
                  >
                    Petugas Dituju
                  </label>
                  <div className="relative">
                    <UserCheck className="w-4 h-4 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="orangDituju"
                      type="text"
                      maxLength={VALIDATION_LIMITS.orangDituju.max}
                      value={orangDituju}
                      onChange={(e) => setOrangDituju(e.target.value)}
                      placeholder="Opsional"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="jumlahTamu"
                    className="block text-xs font-semibold text-[#14201B] mb-1.5"
                  >
                    Jml Tamu
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="jumlahTamu"
                      type="number"
                      min={VALIDATION_LIMITS.jumlahTamu.min}
                      max={VALIDATION_LIMITS.jumlahTamu.max}
                      value={jumlahTamu}
                      onChange={(e) => setJumlahTamu(Number(e.target.value))}
                      className="w-full pl-9 pr-2.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors"
                    />
                  </div>
                </div>
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="keperluan"
                  className="block text-xs font-semibold text-[#14201B] mb-1.5"
                >
                  Keperluan / Maksud Kunjungan <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <ClipboardList className="w-4 h-4 text-[#61736B] absolute left-3.5 top-3 pointer-events-none" />
                  <textarea
                    id="keperluan"
                    required
                    rows={3}
                    maxLength={VALIDATION_LIMITS.keperluan.max}
                    value={keperluan}
                    onChange={(e) => setKeperluan(e.target.value)}
                    placeholder="Tuliskan maksud kunjungan secara singkat dan jelas..."
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors resize-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-[#61736B] text-right font-mono tabular-nums">
                  {keperluan.length}/{VALIDATION_LIMITS.keperluan.max}
                </p>
              </div>
            </div>

            {/* Optional Isolated Private Contact Fields */}
            <div className="mt-4 pt-5 border-t border-[#EBF0EC]">
              <button
                type="button"
                onClick={() => setShowContactFields((prev) => !prev)}
                className="w-full flex items-center justify-between gap-4 text-left group"
              >
                <div>
                  <h4 className="text-sm font-semibold text-[#14201B] group-hover:text-[#0D5C43] transition-colors">
                    Kontak & Alamat Lengkap (Opsional)
                  </h4>
                  <p className="text-xs text-[#61736B] mt-0.5">
                    Disimpan terpisah dan hanya dapat dibaca oleh petugas resepsionis berwenang.
                  </p>
                </div>
                <span className="p-1.5 rounded-lg bg-[#F8FAF9] border border-[#DCE5DF] text-[#4A5B53] shrink-0">
                  {showContactFields ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {showContactFields && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                  <div>
                    <label
                      htmlFor="noTelepon"
                      className="block text-xs font-medium text-[#14201B] mb-1.5"
                    >
                      No. Telepon / WhatsApp
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="noTelepon"
                        type="tel"
                        maxLength={VALIDATION_LIMITS.noTelepon.max}
                        value={noTelepon}
                        onChange={(e) => setNoTelepon(e.target.value)}
                        placeholder="0812xxxxxxxx"
                        className="w-full pl-9 pr-3 py-2 text-sm font-mono tabular-nums bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="identitas"
                      className="block text-xs font-medium text-[#14201B] mb-1.5"
                    >
                      Jenis Identitas
                    </label>
                    <input
                      id="identitas"
                      type="text"
                      maxLength={VALIDATION_LIMITS.identitas.max}
                      value={identitas}
                      onChange={(e) => setIdentitas(e.target.value)}
                      placeholder="KTP / Kartu Pegawai / SIM"
                      className="w-full px-3 py-2 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="alamatLengkap"
                      className="block text-xs font-medium text-[#14201B] mb-1.5"
                    >
                      Alamat Lengkap
                    </label>
                    <div className="relative">
                      <MapPin className="w-3.5 h-3.5 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="alamatLengkap"
                        type="text"
                        maxLength={VALIDATION_LIMITS.alamatLengkap.max}
                        value={alamatLengkap}
                        onChange={(e) => setAlamatLengkap(e.target.value)}
                        placeholder="RT/RW, Dusun, Kecamatan"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white transition-colors"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-7 pt-6 border-t border-[#EBF0EC] flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-[#61736B]">
                Tanda <span className="text-red-600 font-semibold">*</span> wajib diisi sebelum menekan Simpan.
              </p>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={submitting}
                  className="px-4 py-2.5 text-sm font-medium text-[#4A5B53] bg-[#F8FAF9] border border-[#CFDAD3] rounded-xl hover:bg-[#EEF3F0] transition-colors whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0D5C43] rounded-xl hover:bg-[#094331] active:scale-[0.99] disabled:opacity-50 transition-all shadow-xs whitespace-nowrap shrink-0"
                >
                  <Save className="w-4 h-4" />
                  <span>{submitting ? 'Menyimpan...' : 'Simpan'}</span>
                </button>
              </div>
            </div>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
};
