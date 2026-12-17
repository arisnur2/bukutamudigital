import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, LogIn, Mail, User as UserIcon, X } from 'lucide-react';
import {
  claimInitialAdmin,
  fetchAuthStatus,
  loginAccount,
  type AuthBootstrapStatus,
} from '../api';
import { VALIDATION_LIMITS, type AppUser } from '../types';

interface AdminLoginModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: AppUser) => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  open,
  onClose,
  onAuthenticated,
}) => {
  const [status, setStatus] = useState<AuthBootstrapStatus | null>(null);
  const [isClaimMode, setIsClaimMode] = useState(false);

  const [email, setEmail] = useState('kebonagung.tu@gmail.com');
  const [nama, setNama] = useState('Admin Tata Usaha');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setErrorMsg(null);
    fetchAuthStatus()
      .then((res) => {
        if (!active) return;
        setStatus(res);
        setIsClaimMode(!res.hasAdmin && !res.hasPasscodeGate);
      })
      .catch(() => {
        if (!active) return;
        setStatus(null);
        setIsClaimMode(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Masukkan Email (User ID) dan Password Anda.');
      return;
    }

    if (isClaimMode && password.length < VALIDATION_LIMITS.passwordMin) {
      setErrorMsg(`Password admin minimal ${VALIDATION_LIMITS.passwordMin} karakter.`);
      return;
    }

    setBusy(true);
    try {
      const res = isClaimMode
        ? await claimInitialAdmin({ email: email.trim(), password, nama: nama.trim() })
        : await loginAccount({ email: email.trim(), password });

      setPassword('');
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal melakukan autentikasi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-login-title"
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#DCE5DF] rounded-xl max-w-md w-full p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EBF0EC]">
          <div>
            <h2 id="admin-login-title" className="text-xl font-semibold text-[#14201B]">
              {isClaimMode ? 'Aktivasi Awal Akun Admin' : 'Masuk Admin & Petugas'}
            </h2>
            <p className="text-xs text-[#61736B] mt-1">
              {isClaimMode
                ? 'Database D1 belum memiliki akun admin aktif. Tetapkan kata sandi awal untuk akun admin terdaftar.'
                : 'Khusus pengelola Buku Tamu UPTD Puskesmas Kebonagung Pacitan.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela login"
            className="p-1.5 text-[#61736B] hover:text-[#14201B] rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {isClaimMode && (
            <div>
              <label
                htmlFor="adminNama"
                className="block text-xs font-medium text-[#14201B] mb-1.5"
              >
                Nama Pengelola
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="adminNama"
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.staffNama.max}
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Admin Tata Usaha"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="adminEmail"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              User ID / Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="adminEmail"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kebonagung.tu@gmail.com"
                className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
              />
            </div>
            {isClaimMode && status?.allowedAdminEmails && (
              <p className="mt-1 text-[11px] text-[#61736B]">
                Email diizinkan: {status.allowedAdminEmails.join(' · ')}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="adminPassword"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              {isClaimMode ? 'Buat Password Admin (Min. 8 karakter)' : 'Password'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="adminPassword"
                type="password"
                required
                minLength={isClaimMode ? VALIDATION_LIMITS.passwordMin : 1}
                autoComplete={isClaimMode ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isClaimMode ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
                className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] disabled:opacity-50 transition-colors"
          >
            {isClaimMode ? <KeyRound className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            <span>
              {busy
                ? 'Memproses...'
                : isClaimMode
                  ? 'Aktifkan Admin & Masuk'
                  : 'Masuk'}
            </span>
          </button>

          {status && !status.hasAdmin && !status.hasPasscodeGate && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setIsClaimMode((prev) => !prev);
                  setErrorMsg(null);
                }}
                className="text-xs text-[#0D5C43] hover:underline underline-offset-4"
              >
                {isClaimMode
                  ? 'Sudah punya akun terdaftar? Masuk di sini'
                  : 'Belum aktivasi admin awal di D1? Aktifkan di sini'}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
