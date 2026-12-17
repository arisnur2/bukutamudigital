import React, { useState } from 'react';
import { ShieldCheck, Star, Trash2, UserPlus } from 'lucide-react';
import {
  createStaffAccount,
  deleteStaffAccount,
  updateStaffAccount,
} from '../api';
import {
  type AppUser,
  type StaffMember,
  type SurveyRecord,
  type UserRole,
  VALIDATION_LIMITS,
} from '../types';
import { formatTanggalWIB } from '../utils/formatters';

interface StaffAdminPanelProps {
  user: AppUser;
  role: UserRole;
  staffList: StaffMember[];
  surveys: SurveyRecord[];
  onStaffChanged: () => void;
}

export const StaffAdminPanel: React.FC<StaffAdminPanelProps> = ({
  user,
  role,
  staffList,
  surveys,
  onStaffChanged,
}) => {
  const [staffNama, setStaffNama] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffJabatan, setStaffJabatan] = useState('Petugas Resepsionis');
  const [staffPassword, setStaffPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (role !== 'admin' && role !== 'staff') return null;

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role !== 'admin') return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const nama = staffNama.trim().slice(0, VALIDATION_LIMITS.staffNama.max);
    const email = staffEmail.trim().toLowerCase().slice(0, VALIDATION_LIMITS.staffEmail.max);
    const jabatan = staffJabatan.trim().slice(0, VALIDATION_LIMITS.staffJabatan.max);

    if (nama.length < VALIDATION_LIMITS.staffNama.min || !email.includes('@')) {
      setErrorMsg('Lengkapi nama petugas dan email yang valid.');
      return;
    }
    if (staffPassword.length < VALIDATION_LIMITS.passwordMin) {
      setErrorMsg(`Password awal petugas minimal ${VALIDATION_LIMITS.passwordMin} karakter.`);
      return;
    }

    setSaving(true);
    try {
      await createStaffAccount({
        nama,
        email,
        jabatan: jabatan || 'Petugas Resepsionis',
        password: staffPassword,
      });
      setStaffNama('');
      setStaffEmail('');
      setStaffPassword('');
      setSuccessMsg(`Akun petugas ${nama} (${email}) berhasil ditambahkan ke D1.`);
      onStaffChanged();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan data petugas ke server.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStaff = async (member: StaffMember) => {
    if (role !== 'admin') return;
    setErrorMsg(null);
    try {
      await updateStaffAccount(member.id, { aktif: !member.aktif });
      onStaffChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status petugas.');
    }
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    if (role !== 'admin') return;
    setErrorMsg(null);
    try {
      await deleteStaffAccount(member.id);
      onStaffChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus petugas.');
    }
  };

  return (
    <section id="kelola-petugas" className="scroll-mt-24 space-y-8">
      <div className="bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#EBF0EC]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EAF4EF] text-[#0D5C43] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-[#14201B]">
                Panel Petugas & Administrator
              </h3>
              <p className="text-xs text-[#61736B]">
                Masuk sebagai <span className="font-medium text-[#14201B]">{user.email}</span> · Peran:{' '}
                <span className="font-semibold text-[#0D5C43] uppercase">{role}</span>
              </p>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="mt-4 p-3 rounded-lg bg-[#EAF4EF] border border-[#BBD8C9] text-xs text-[#0D5C43]">
            {successMsg}
          </div>
        )}

        {role === 'admin' && (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <form onSubmit={handleAddStaff} className="lg:col-span-5 space-y-4">
              <h4 className="text-sm font-semibold text-[#14201B]">
                Tambah Akun Petugas Resepsionis
              </h4>
              <p className="text-xs text-[#61736B]">
                Petugas aktif dapat melihat seluruh daftar buku tamu, kontak privat, dan melakukan check-out kunjungan.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#14201B] mb-1">
                  Nama Petugas <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.staffNama.max}
                  value={staffNama}
                  onChange={(e) => setStaffNama(e.target.value)}
                  placeholder="Contoh: Siti Aminah, A.Md.Keb"
                  className="w-full px-3 py-2 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#14201B] mb-1">
                  Email / User ID Petugas <span className="text-red-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  maxLength={VALIDATION_LIMITS.staffEmail.max}
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="petugas@puskesmas-kebonagung.id"
                  className="w-full px-3 py-2 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#14201B] mb-1">
                  Jabatan / Unit <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.staffJabatan.max}
                  value={staffJabatan}
                  onChange={(e) => setStaffJabatan(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#14201B] mb-1">
                  Password Awal (Min. 8 karakter) <span className="text-red-600">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={VALIDATION_LIMITS.passwordMin}
                  maxLength={VALIDATION_LIMITS.passwordMax}
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full px-3 py-2 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Daftarkan Petugas'}</span>
              </button>
            </form>

            <div className="lg:col-span-7">
              <h4 className="text-sm font-semibold text-[#14201B] mb-3">
                Daftar Petugas Terdaftar ({staffList.length})
              </h4>

              {staffList.length === 0 ? (
                <div className="p-6 border border-dashed border-[#CFDAD3] rounded-lg text-center text-xs text-[#61736B]">
                  Belum ada petugas tambahan. Tambahkan petugas resepsionis melalui formulir di samping.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#EBF0EC] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8FAF9] border-b border-[#EBF0EC] text-[#4A5B53]">
                        <th className="py-2.5 px-3">Petugas</th>
                        <th className="py-2.5 px-3">Jabatan</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF0EC]">
                      {staffList.map((member) => (
                        <tr key={member.id}>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-[#14201B]">{member.nama}</div>
                            <div className="text-[11px] text-[#61736B] font-mono">
                              {member.email}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[#4A5B53]">{member.jabatan}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`font-medium ${
                                member.aktif ? 'text-[#0D5C43]' : 'text-[#61736B]'
                              }`}
                            >
                              {member.aktif ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => handleToggleStaff(member)}
                              className="text-xs font-medium text-[#0D5C43] hover:underline"
                            >
                              {member.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStaff(member)}
                              className="inline-flex items-center text-red-700 hover:text-red-900"
                              aria-label={`Hapus ${member.nama}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Recent Surveys Table */}
        <div className="mt-8 pt-6 border-t border-[#EBF0EC]">
          <h4 className="text-sm font-semibold text-[#14201B] mb-3">
            Ulasan Kepuasan Pelayanan Terbaru ({surveys.length})
          </h4>
          {surveys.length === 0 ? (
            <p className="text-xs text-[#61736B]">Belum ada ulasan kepuasan yang dikirimkan tamu.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {surveys.slice(0, 6).map((srv) => (
                <div
                  key={srv.id}
                  className="p-3.5 bg-[#F8FAF9] border border-[#EBF0EC] rounded-lg text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center gap-1 text-amber-600 font-semibold font-mono tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>{srv.rating}/5</span>
                    </div>
                    <span className="text-[11px] text-[#61736B] font-mono tabular-nums">
                      {formatTanggalWIB(srv.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[#31413A]">
                    {srv.komentar || 'Tidak ada catatan tambahan.'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
