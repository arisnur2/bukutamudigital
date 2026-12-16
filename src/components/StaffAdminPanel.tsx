import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Copy, Check, Shield, Trash2, UserCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  type StaffMember,
  type SurveyRecord,
  type UserRole,
  VALIDATION_LIMITS,
} from '../types';
import { formatTanggalWIB } from '../utils/formatters';

interface StaffAdminPanelProps {
  user: User;
  role: UserRole;
  staffList: StaffMember[];
  surveys: SurveyRecord[];
}

export const StaffAdminPanel: React.FC<StaffAdminPanelProps> = ({
  user,
  role,
  staffList,
  surveys,
}) => {
  const [copiedUid, setCopiedUid] = useState(false);

  const [staffUidInput, setStaffUidInput] = useState('');
  const [staffNama, setStaffNama] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffJabatan, setStaffJabatan] = useState('Petugas Resepsionis');
  const [savingStaff, setSavingStaff] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role !== 'admin') return;
    setFormMsg(null);

    const uid = staffUidInput.trim();
    const nama = staffNama.trim().slice(0, VALIDATION_LIMITS.staffNama.max);
    const email = staffEmail.trim().slice(0, VALIDATION_LIMITS.staffEmail.max);
    const jabatan = staffJabatan.trim().slice(0, VALIDATION_LIMITS.staffJabatan.max);

    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
      setFormMsg('UID petugas harus berupa huruf/angka tanpa spasi (4–128 karakter).');
      return;
    }
    if (nama.length < VALIDATION_LIMITS.staffNama.min || email.length < VALIDATION_LIMITS.staffEmail.min) {
      setFormMsg('Nama dan email petugas wajib diisi lengkap.');
      return;
    }

    setSavingStaff(true);
    const path = `staff/${uid}`;
    try {
      await setDoc(doc(db, 'staff', uid), {
        nama,
        email,
        jabatan: jabatan || 'Petugas Resepsionis',
        aktif: true,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStaffUidInput('');
      setStaffNama('');
      setStaffEmail('');
      setStaffJabatan('Petugas Resepsionis');
      setFormMsg('Petugas berhasil ditambahkan.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        setFormMsg('Gagal menambahkan petugas.');
      }
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaff = async (member: StaffMember) => {
    if (role !== 'admin') return;
    const path = `staff/${member.id}`;
    try {
      await updateDoc(doc(db, 'staff', member.id), {
        aktif: !member.aktif,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleRemoveStaff = async (member: StaffMember) => {
    if (role !== 'admin') return;
    const path = `staff/${member.id}`;
    try {
      await deleteDoc(doc(db, 'staff', member.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <section className="space-y-8 no-print">
      {/* User Identity & Access Bar */}
      <div className="bg-white border border-[#DCE5DF] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#EAF4EF] text-[#0D5C43] flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#14201B]">
              {user.displayName || user.email}
            </p>
            <p className="text-xs text-[#61736B] mt-0.5">
              Peran:{' '}
              <span className="font-medium text-[#0D5C43]">
                {role === 'admin'
                  ? 'Administrator Puskesmas'
                  : role === 'staff'
                    ? 'Petugas Resepsionis'
                    : 'Tamu Terverifikasi'}
              </span>{' '}
              <span aria-hidden="true">·</span> UID:{' '}
              <span className="font-mono text-[#14201B]">{user.uid}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopyUid}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] transition-colors whitespace-nowrap shrink-0"
        >
          {copiedUid ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#0D5C43]" />
              <span>UID Disalin</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Salin UID Akun</span>
            </>
          )}
        </button>
      </div>

      {/* Admin Only: Staff Management & Survey Responses */}
      {role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8">
            <div className="pb-4 border-b border-[#EBF0EC]">
              <h3 className="text-lg font-semibold text-[#14201B]">
                Kelola Petugas Resepsionis & Tata Usaha
              </h3>
              <p className="text-xs text-[#61736B] mt-1">
                Berikan akses pemantauan seluruh buku tamu kepada petugas dengan memasukkan UID akun Google mereka.
              </p>
            </div>

            {formMsg && (
              <div className="mt-4 p-3 rounded-lg bg-[#EAF4EF] border border-[#BBD8C9] text-xs text-[#0D5C43]">
                {formMsg}
              </div>
            )}

            <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
              <input
                type="text"
                required
                value={staffUidInput}
                onChange={(e) => setStaffUidInput(e.target.value)}
                placeholder="UID Akun Google Petugas"
                className="px-3 py-2 text-xs font-mono bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
              />
              <input
                type="text"
                required
                value={staffNama}
                onChange={(e) => setStaffNama(e.target.value)}
                placeholder="Nama Petugas"
                className="px-3 py-2 text-xs bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
              />
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="Email Google Petugas"
                className="px-3 py-2 text-xs bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
              />
              <input
                type="text"
                required
                value={staffJabatan}
                onChange={(e) => setStaffJabatan(e.target.value)}
                placeholder="Jabatan (misal: Staf Tata Usaha)"
                className="px-3 py-2 text-xs bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
              />
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] disabled:opacity-50 transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{savingStaff ? 'Menambahkan...' : 'Daftarkan Petugas'}</span>
                </button>
              </div>
            </form>

            <div className="mt-6 pt-5 border-t border-[#EBF0EC]">
              {staffList.length === 0 ? (
                <p className="text-xs text-[#61736B]">
                  Belum ada petugas tambahan yang terdaftar.
                </p>
              ) : (
                <ul className="divide-y divide-[#EBF0EC]">
                  {staffList.map((member) => (
                    <li
                      key={member.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-[#14201B]">{member.nama}</p>
                        <p className="text-[#61736B]">
                          {member.jabatan} <span aria-hidden="true">·</span> {member.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleStaff(member)}
                          className={`px-2.5 py-1 rounded-md border font-medium transition-colors ${
                            member.aktif
                              ? 'border-[#BBD8C9] bg-[#EAF4EF] text-[#0D5C43]'
                              : 'border-[#CFDAD3] bg-[#F8FAF9] text-[#61736B]'
                          }`}
                        >
                          {member.aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveStaff(member)}
                          aria-label={`Hapus ${member.nama}`}
                          className="p-1.5 text-red-700 hover:bg-red-50 rounded-md transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Survey Feedback List */}
          <div className="lg:col-span-5 bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8">
            <h3 className="text-lg font-semibold text-[#14201B] pb-4 border-b border-[#EBF0EC]">
              Masukan & Survei Tamu Terbaru
            </h3>
            {surveys.length === 0 ? (
              <p className="text-xs text-[#61736B] mt-5">
                Belum ada ulasan kepuasan tamu yang tercatat.
              </p>
            ) : (
              <ul className="divide-y divide-[#EBF0EC] mt-2">
                {surveys.slice(0, 6).map((s) => (
                  <li key={s.id} className="py-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#0D5C43] tabular-nums">
                        Skor {s.rating}/5
                      </span>
                      <span className="text-[#61736B] font-mono tabular-nums">
                        {formatTanggalWIB(s.createdAt)}
                      </span>
                    </div>
                    <p className="text-[#31413A] mt-1 leading-relaxed">
                      {s.komentar || 'Tamu memberikan penilaian tanpa catatan tambahan.'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
