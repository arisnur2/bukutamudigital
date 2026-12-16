import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Building2, RotateCcw, Save } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_INSTITUTION_PROFILE,
  type InstitutionProfile,
  VALIDATION_LIMITS,
} from '../types';
import { formatTanggalWIB } from '../utils/formatters';

interface InstitutionEditorProps {
  user: User;
  institution: InstitutionProfile;
}

export const InstitutionEditor: React.FC<InstitutionEditorProps> = ({
  user,
  institution,
}) => {
  const [namaInstansi, setNamaInstansi] = useState(institution.namaInstansi);
  const [subjudul, setSubjudul] = useState(institution.subjudul);
  const [alamat, setAlamat] = useState(institution.alamat);
  const [jamLayanan, setJamLayanan] = useState(institution.jamLayanan);
  const [layananDarurat, setLayananDarurat] = useState(institution.layananDarurat);
  const [telepon, setTelepon] = useState(institution.telepon);
  const [email, setEmail] = useState(institution.email);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setNamaInstansi(institution.namaInstansi);
    setSubjudul(institution.subjudul);
    setAlamat(institution.alamat);
    setJamLayanan(institution.jamLayanan);
    setLayananDarurat(institution.layananDarurat);
    setTelepon(institution.telepon);
    setEmail(institution.email);
  }, [institution]);

  const handleRestoreDefaults = () => {
    setNamaInstansi(DEFAULT_INSTITUTION_PROFILE.namaInstansi);
    setSubjudul(DEFAULT_INSTITUTION_PROFILE.subjudul);
    setAlamat(DEFAULT_INSTITUTION_PROFILE.alamat);
    setJamLayanan(DEFAULT_INSTITUTION_PROFILE.jamLayanan);
    setLayananDarurat(DEFAULT_INSTITUTION_PROFILE.layananDarurat);
    setTelepon(DEFAULT_INSTITUTION_PROFILE.telepon);
    setEmail(DEFAULT_INSTITUTION_PROFILE.email);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanNama = namaInstansi.trim().slice(0, VALIDATION_LIMITS.instNama.max);
    const cleanSubjudul = subjudul.trim().slice(0, VALIDATION_LIMITS.instSubjudul.max);
    const cleanAlamat = alamat.trim().slice(0, VALIDATION_LIMITS.instAlamat.max);
    const cleanJam = jamLayanan.trim().slice(0, VALIDATION_LIMITS.instJamLayanan.max);
    const cleanDarurat = layananDarurat.trim().slice(0, VALIDATION_LIMITS.instLayananDarurat.max);
    const cleanTelp = telepon.trim().slice(0, VALIDATION_LIMITS.instTelepon.max);
    const cleanEmail = email.trim().slice(0, VALIDATION_LIMITS.instEmail.max);

    if (cleanNama.length < VALIDATION_LIMITS.instNama.min) {
      setFeedback({ type: 'err', text: 'Nama instansi minimal 2 karakter.' });
      return;
    }
    if (cleanSubjudul.length < VALIDATION_LIMITS.instSubjudul.min) {
      setFeedback({ type: 'err', text: 'Nama instansi induk / subjudul minimal 2 karakter.' });
      return;
    }
    if (cleanAlamat.length < VALIDATION_LIMITS.instAlamat.min) {
      setFeedback({ type: 'err', text: 'Alamat instansi minimal 5 karakter.' });
      return;
    }
    if (cleanJam.length < VALIDATION_LIMITS.instJamLayanan.min) {
      setFeedback({ type: 'err', text: 'Jam layanan minimal 5 karakter.' });
      return;
    }

    setSaving(true);
    const path = 'settings/institution';
    try {
      await setDoc(doc(db, 'settings', 'institution'), {
        namaInstansi: cleanNama,
        subjudul: cleanSubjudul,
        alamat: cleanAlamat,
        jamLayanan: cleanJam,
        layananDarurat: cleanDarurat,
        telepon: cleanTelp,
        email: cleanEmail,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      setFeedback({
        type: 'ok',
        text: 'Informasi kelembagaan berhasil disimpan dan langsung diperbarui pada halaman tamu.',
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, path);
      } catch {
        setFeedback({
          type: 'err',
          text: 'Gagal menyimpan informasi kelembagaan. Pastikan Anda masuk sebagai admin terverifikasi.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="kelola-kelembagaan" className="scroll-mt-24 no-print">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EBF0EC]">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EAF4EF] text-[#0D5C43] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-[#14201B]">
                Edit Informasi Kelembagaan
              </h3>
              <p className="text-xs text-[#61736B] mt-0.5">
                Perubahan otomatis tampil di halaman utama tamu, footer, dan kop cetak laporan buku tamu.
              </p>
            </div>
          </div>

          {institution.updatedAt && (
            <span className="text-xs font-mono tabular-nums text-[#61736B]">
              Diperbarui: {formatTanggalWIB(institution.updatedAt)}
            </span>
          )}
        </div>

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            className={`mt-5 p-3.5 rounded-lg text-xs border ${
              feedback.type === 'ok'
                ? 'bg-[#EAF4EF] border-[#BBD8C9] text-[#0D5C43]'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
          <div>
            <label
              htmlFor="instNama"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              Nama Instansi <span className="text-red-600">*</span>
            </label>
            <input
              id="instNama"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.instNama.max}
              value={namaInstansi}
              onChange={(e) => setNamaInstansi(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="instSubjudul"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              Instansi Induk / Keterangan Wilayah <span className="text-red-600">*</span>
            </label>
            <input
              id="instSubjudul"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.instSubjudul.max}
              value={subjudul}
              onChange={(e) => setSubjudul(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="instAlamat"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              Alamat Lengkap <span className="text-red-600">*</span>
            </label>
            <input
              id="instAlamat"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.instAlamat.max}
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="instJam"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              Jam Operasional Tamu <span className="text-red-600">*</span>
            </label>
            <input
              id="instJam"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.instJamLayanan.max}
              value={jamLayanan}
              onChange={(e) => setJamLayanan(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="instTelepon"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              No. Telepon Resmi
            </label>
            <input
              id="instTelepon"
              type="text"
              maxLength={VALIDATION_LIMITS.instTelepon.max}
              value={telepon}
              onChange={(e) => setTelepon(e.target.value)}
              placeholder="Contoh: (0357) xxxxxx"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="instEmail"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              Email Resmi Instansi
            </label>
            <input
              id="instEmail"
              type="email"
              maxLength={VALIDATION_LIMITS.instEmail.max}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="kebonagung.tu@gmail.com"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="instDarurat"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              Keterangan Layanan Darurat & Tata Usaha
            </label>
            <textarea
              id="instDarurat"
              rows={2}
              maxLength={VALIDATION_LIMITS.instLayananDarurat.max}
              value={layananDarurat}
              onChange={(e) => setLayananDarurat(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43] focus:bg-white resize-none"
            />
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-[#EBF0EC] flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#4A5B53] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Isi Standar</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Informasi Kelembagaan'}</span>
          </button>
        </div>
      </form>
    </section>
  );
};
