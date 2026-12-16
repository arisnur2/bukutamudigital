import React, { useState } from 'react';
import { Lock, LogIn, Mail, X } from 'lucide-react';
import {
  registerEmailAccount,
  signInWithEmail,
  signInWithGoogle,
} from '../firebase';

interface AdminLoginModalProps {
  open: boolean;
  onClose: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  open,
  onClose,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!open) return null;

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'Metode masuk Email/Password belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password). Silakan aktifkan terlebih dahulu atau gunakan tombol Masuk dengan Google di bawah.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Email atau kata sandi tidak sesuai, atau akun belum dibuat di Firebase Authentication.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Email tersebut sudah terdaftar. Silakan langsung masuk dengan kata sandi Anda.';
    }
    if (code === 'auth/weak-password') {
      return 'Kata sandi minimal 6 karakter.';
    }
    if (code === 'auth/invalid-email') {
      return 'Format alamat email tidak valid.';
    }
    return err instanceof Error ? err.message : 'Gagal melakukan autentikasi.';
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Masukkan Email (User ID) dan Password Anda.');
      return;
    }

    setBusy(true);
    try {
      if (isRegisterMode) {
        await registerEmailAccount(email, password);
        setInfoMsg(
          'Akun dibuat dan email verifikasi telah dikirim. Silakan cek kotak masuk email Anda untuk memverifikasi akun sebelum mengakses data admin.'
        );
      } else {
        await signInWithEmail(email, password);
        onClose();
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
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
              {isRegisterMode ? 'Aktivasi Akun Admin' : 'Masuk Admin & Petugas'}
            </h2>
            <p className="text-xs text-[#61736B] mt-1">
              Khusus pengelola Buku Tamu UPTD Puskesmas Kebonagung Pacitan.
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

        {infoMsg && (
          <div className="mt-4 p-3 rounded-lg bg-[#EAF4EF] border border-[#BBD8C9] text-xs text-[#0D5C43] leading-relaxed">
            {infoMsg}
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="mt-5 space-y-4">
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
          </div>

          <div>
            <label
              htmlFor="adminPassword"
              className="block text-xs font-medium text-[#14201B] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#61736B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="adminPassword"
                type="password"
                required
                autoComplete={isRegisterMode ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg text-[#14201B] placeholder:text-[#86968E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C43]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] disabled:opacity-50 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>
              {busy
                ? 'Memproses...'
                : isRegisterMode
                  ? 'Daftarkan Akun Email'
                  : 'Masuk'}
            </span>
          </button>

          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setIsRegisterMode((prev) => !prev);
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className="text-xs text-[#0D5C43] hover:underline underline-offset-4"
            >
              {isRegisterMode
                ? 'Sudah punya akun terdaftar? Masuk di sini'
                : 'Pertama kali memakai Email/Password? Aktivasi akun di sini'}
            </button>
          </div>
        </form>

        <div className="mt-5 pt-5 border-t border-[#EBF0EC]">
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleLogin}
            className="w-full px-4 py-2.5 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] disabled:opacity-50 transition-colors"
          >
            Masuk Cepat dengan Akun Google
          </button>
        </div>
      </div>
    </div>
  );
};
