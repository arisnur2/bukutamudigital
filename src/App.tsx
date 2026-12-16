import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { MotionConfig } from 'motion/react';
import {
  Clock,
  LogIn,
  LogOut,
  Mail,
  MailCheck,
  MapPin,
  Phone,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isBootstrappedAdminEmail,
  OperationType,
  resendVerificationEmail,
  signOutUser,
} from './firebase';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AnalyticsAndDirectory } from './components/AnalyticsAndDirectory';
import { CheckInForm, type SessionVisitReceipt } from './components/CheckInForm';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InstitutionEditor } from './components/InstitutionEditor';
import { StaffAdminPanel } from './components/StaffAdminPanel';
import { VisitLogbook } from './components/VisitLogbook';
import {
  DEFAULT_INSTITUTION_PROFILE,
  type InstitutionProfile,
  type StaffMember,
  type SurveyRecord,
  type UserRole,
  type VisitRecord,
} from './types';
import { formatHariIniID, isSameDay } from './utils/formatters';

type AdminTab = 'logbook' | 'rekap' | 'kelembagaan' | 'form';

function PuskesmasEmblem() {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="44" height="44" rx="12" fill="#0D5C43" />
      <rect x="4" y="4" width="36" height="36" rx="9" stroke="#C59B27" strokeOpacity="0.45" strokeWidth="1" />
      <path
        d="M22 12V32M12 22H32"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="22" cy="22" r="3" fill="#C59B27" />
    </svg>
  );
}

function BukuTamuApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<UserRole>('guest');
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [verifMsg, setVerifMsg] = useState<string | null>(null);
  const [adminTab, setAdminTab] = useState<AdminTab>('logbook');

  const [institution, setInstitution] = useState<InstitutionProfile>(
    DEFAULT_INSTITUTION_PROFILE
  );
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [visitsLoading, setVisitsLoading] = useState(false);
  const [sessionVisits, setSessionVisits] = useState<SessionVisitReceipt[]>([]);
  const [surveys, setSurveys] = useState<SurveyRecord[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);

  const formSectionRef = useRef<HTMLElement | null>(null);

  const scrollToForm = () => {
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // 0. Live Institutional Profile Subscription (public read)
  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'settings', 'institution'),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as Partial<InstitutionProfile>;
          setInstitution({
            namaInstansi: data.namaInstansi || DEFAULT_INSTITUTION_PROFILE.namaInstansi,
            subjudul: data.subjudul || DEFAULT_INSTITUTION_PROFILE.subjudul,
            alamat: data.alamat || DEFAULT_INSTITUTION_PROFILE.alamat,
            jamLayanan: data.jamLayanan || DEFAULT_INSTITUTION_PROFILE.jamLayanan,
            layananDarurat:
              data.layananDarurat ?? DEFAULT_INSTITUTION_PROFILE.layananDarurat,
            telepon: data.telepon ?? DEFAULT_INSTITUTION_PROFILE.telepon,
            email: data.email ?? DEFAULT_INSTITUTION_PROFILE.email,
            updatedByUid: data.updatedByUid,
            updatedAt: data.updatedAt ?? null,
          });
        } else {
          setInstitution(DEFAULT_INSTITUTION_PROFILE);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/institution');
      }
    );
    return unsubscribe;
  }, []);

  // 1. Auth & Role Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser || !currentUser.emailVerified) {
        setRole('guest');
        setVisits([]);
        setSurveys([]);
        setStaffList([]);
        setAuthReady(true);
        return;
      }

      if (isBootstrappedAdminEmail(currentUser.email)) {
        setRole('admin');
        setAuthReady(true);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
        if (adminSnap.exists()) {
          setRole('admin');
          setAuthReady(true);
          return;
        }
        const staffSnap = await getDoc(doc(db, 'staff', currentUser.uid));
        if (staffSnap.exists() && staffSnap.data()?.aktif === true) {
          setRole('staff');
          setAuthReady(true);
          return;
        }
      } catch {
        // Fallback safely to verified visitor role if lookup fails
      }

      setRole('visitor');
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  // 2. Bounded Live Visits Subscription
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || role === 'guest') {
      setVisits([]);
      setVisitsLoading(false);
      return;
    }

    setVisitsLoading(true);
    const isPrivileged = role === 'admin' || role === 'staff';
    const visitsQuery = isPrivileged
      ? query(collection(db, 'visits'), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, 'visits'),
          where('createdByUid', '==', user.uid),
          limit(50)
        );

    const unsubscribe = onSnapshot(
      visitsQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VisitRecord, 'id'>),
        }));
        if (!isPrivileged) {
          rows.sort((a, b) => {
            const ta = a.createdAt?.toMillis() ?? 0;
            const tb = b.createdAt?.toMillis() ?? 0;
            return tb - ta;
          });
        }
        setVisits(rows);
        setVisitsLoading(false);
      },
      (error) => {
        setVisitsLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'visits');
      }
    );

    return unsubscribe;
  }, [authReady, user, role]);

  // 3. Bounded Surveys Subscription
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || role === 'guest') {
      setSurveys([]);
      return;
    }

    const isPrivileged = role === 'admin' || role === 'staff';
    const surveysQuery = isPrivileged
      ? query(collection(db, 'surveys'), orderBy('createdAt', 'desc'), limit(50))
      : query(
          collection(db, 'surveys'),
          where('createdByUid', '==', user.uid),
          limit(25)
        );

    const unsubscribe = onSnapshot(
      surveysQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SurveyRecord, 'id'>),
        }));
        setSurveys(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'surveys');
      }
    );

    return unsubscribe;
  }, [authReady, user, role]);

  // 4. Staff List Subscription (Admin only)
  useEffect(() => {
    if (!authReady || !user || role !== 'admin') {
      setStaffList([]);
      return;
    }

    const staffQuery = query(collection(db, 'staff'), limit(50));
    const unsubscribe = onSnapshot(
      staffQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StaffMember, 'id'>),
        }));
        setStaffList(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'staff');
      }
    );

    return unsubscribe;
  }, [authReady, user, role]);

  const handleTopBarAuthClick = async () => {
    if (user) {
      await signOutUser();
      setVerifMsg(null);
      setAdminTab('logbook');
    } else {
      setLoginModalOpen(true);
    }
  };

  const handleResendVerif = async () => {
    try {
      await resendVerificationEmail();
      setVerifMsg('Email verifikasi telah dikirim ulang. Periksa kotak masuk atau folder spam Anda.');
    } catch {
      setVerifMsg('Gagal mengirim ulang email verifikasi. Coba beberapa saat lagi.');
    }
  };

  const handleReloadUser = async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      window.location.reload();
    }
  };

  const isPrivilegedView = Boolean(
    user && user.emailVerified && (role === 'admin' || role === 'staff')
  );

  const kpis = useMemo(() => {
    const today = new Date();
    const todayVisits = visits.filter((v) => isSameDay(v.createdAt, today));
    const activeVisits = visits.filter((v) => v.status === 'berkunjung');
    const totalVisitorsCount = visits.reduce((acc, v) => acc + (v.jumlahTamu || 1), 0);
    const avgScore =
      surveys.length > 0
        ? (surveys.reduce((acc, s) => acc + s.rating, 0) / surveys.length).toFixed(1)
        : '—';

    return {
      todayCount: todayVisits.length,
      activeCount: activeVisits.length,
      totalGuests: totalVisitorsCount,
      avgScore,
    };
  }, [visits, surveys]);

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F5F8F6] text-[#14201B]"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 80% 45% at 50% 0%, rgba(13, 92, 67, 0.06), transparent 70%)',
      }}
    >
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white/95 backdrop-blur-xs border-b border-[#DCE5DF] sticky top-0 z-30 no-print">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#buku-tamu"
            className="font-editorial text-lg font-bold tracking-tight text-[#14201B] whitespace-nowrap shrink-0 truncate max-w-[260px]"
          >
            {institution.namaInstansi}
          </a>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5B53]"
          >
            {isPrivilegedView ? (
              <>
                <button
                  type="button"
                  onClick={() => setAdminTab('logbook')}
                  className={`hover:text-[#14201B] transition-colors whitespace-nowrap shrink-0 ${
                    adminTab === 'logbook' ? 'text-[#0D5C43] underline underline-offset-4' : ''
                  }`}
                >
                  Daftar Kunjungan
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('rekap')}
                  className={`hover:text-[#14201B] transition-colors whitespace-nowrap shrink-0 ${
                    adminTab === 'rekap' ? 'text-[#0D5C43] underline underline-offset-4' : ''
                  }`}
                >
                  Rekapitulasi
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('kelembagaan')}
                  className={`hover:text-[#14201B] transition-colors whitespace-nowrap shrink-0 ${
                    adminTab === 'kelembagaan' ? 'text-[#0D5C43] underline underline-offset-4' : ''
                  }`}
                >
                  Kelembagaan
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('form')}
                  className={`hover:text-[#14201B] transition-colors whitespace-nowrap shrink-0 ${
                    adminTab === 'form' ? 'text-[#0D5C43] underline underline-offset-4' : ''
                  }`}
                >
                  Input Tamu
                </button>
              </>
            ) : (
              <>
                <a
                  href="#buku-tamu"
                  className="hover:text-[#14201B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Buku Tamu
                </a>
                <a
                  href="#info-layanan"
                  className="hover:text-[#14201B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Jam Layanan
                </a>
              </>
            )}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              disabled={!authReady}
              onClick={handleTopBarAuthClick}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {user ? (
                <>
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Masuk Admin</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Email Verification Notice if signed in with unverified email */}
        {user && !user.emailVerified && (
          <div className="max-w-[1200px] mx-auto px-6 pt-6 no-print">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <MailCheck className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                <div className="text-xs text-amber-950">
                  <p className="font-semibold">
                    Verifikasi Email Diperlukan untuk Akses Admin ({user.email})
                  </p>
                  <p className="mt-1 text-amber-800">
                    Klik tautan verifikasi yang dikirim ke email Anda, lalu muat ulang status akun.
                  </p>
                  {verifMsg && <p className="mt-1.5 font-medium text-[#0D5C43]">{verifMsg}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResendVerif}
                  className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors"
                >
                  Kirim Ulang Email
                </button>
                <button
                  type="button"
                  onClick={handleReloadUser}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] transition-colors"
                >
                  Sudah Verifikasi
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Visitor View: Refined Asymmetric 2-Column Reception Canvas (No Images) */}
        {!isPrivilegedView ? (
          <div className="max-w-[1160px] mx-auto px-6 py-10 lg:py-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              {/* Left Institutional Rail */}
              <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-6 no-print">
                <div className="bg-white border border-[#D4E1D9] rounded-2xl p-6 sm:p-7">
                  <div className="flex items-center gap-3.5">
                    <PuskesmasEmblem />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#0D5C43] tracking-wide">
                        {institution.subjudul}
                      </p>
                      <h2 className="text-base font-semibold text-[#14201B] truncate">
                        {institution.namaInstansi}
                      </h2>
                    </div>
                  </div>

                  <div className="mt-6 pt-5 border-t border-[#EBF0EC]">
                    <p className="text-xs text-[#61736B] font-mono tabular-nums">
                      {formatHariIniID()}
                    </p>
                    <h1
                      className="mt-2 text-2xl sm:text-3xl font-semibold text-[#14201B] leading-tight"
                      style={{ textWrap: 'balance' }}
                    >
                      Buku Tamu Digital
                    </h1>
                    <p className="mt-2.5 text-sm text-[#4A5B53] leading-relaxed">
                      Pencatatan kunjungan resmi tamu kedinasan, mitra, kader, dan masyarakat tanpa perlu membuat akun.
                    </p>
                  </div>

                  {/* Clean 3-Step Guide */}
                  <ol className="mt-6 pt-5 border-t border-[#EBF0EC] space-y-3 text-xs">
                    <li className="flex items-baseline gap-3">
                      <span className="font-mono font-semibold text-[#0D5C43] tabular-nums">01.</span>
                      <span className="text-[#31413A]">Pilih kategori & isi nama serta asal instansi</span>
                    </li>
                    <li className="flex items-baseline gap-3">
                      <span className="font-mono font-semibold text-[#0D5C43] tabular-nums">02.</span>
                      <span className="text-[#31413A]">Tentukan unit tujuan dan maksud kunjungan</span>
                    </li>
                    <li className="flex items-baseline gap-3">
                      <span className="font-mono font-semibold text-[#0D5C43] tabular-nums">03.</span>
                      <span className="text-[#31413A]">Tekan Simpan untuk memperoleh nomor registrasi</span>
                    </li>
                  </ol>
                </div>

                {/* Live Institutional Info Card */}
                <section
                  id="info-layanan"
                  className="bg-white border border-[#D4E1D9] rounded-2xl p-6 space-y-4 text-xs"
                >
                  <h3 className="text-sm font-semibold text-[#14201B] pb-3 border-b border-[#EBF0EC]">
                    Informasi Pelayanan
                  </h3>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#0D5C43] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium text-[#14201B]">Alamat</p>
                      <p className="text-[#4A5B53] mt-0.5 leading-relaxed">{institution.alamat}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-[#0D5C43] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium text-[#14201B]">Jam Operasional Tamu</p>
                      <p className="text-[#4A5B53] mt-0.5 tabular-nums leading-relaxed">
                        {institution.jamLayanan}
                      </p>
                    </div>
                  </div>
                  {institution.layananDarurat && (
                    <div className="pt-3 border-t border-[#EBF0EC] text-[#4A5B53] leading-relaxed">
                      {institution.layananDarurat}
                    </div>
                  )}
                  {(institution.telepon || institution.email) && (
                    <div className="pt-3 border-t border-[#EBF0EC] space-y-1.5 font-mono text-[11px] text-[#4A5B53]">
                      {institution.telepon && (
                        <p className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-[#0D5C43]" />
                          <span>{institution.telepon}</span>
                        </p>
                      )}
                      {institution.email && (
                        <p className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5 text-[#0D5C43]" />
                          <span>{institution.email}</span>
                        </p>
                      )}
                    </div>
                  )}
                </section>
              </aside>

              {/* Right Interactive Guestbook Form */}
              <div className="lg:col-span-8 space-y-6">
                <section id="buku-tamu" ref={formSectionRef} className="scroll-mt-24 no-print">
                  <CheckInForm
                    user={user}
                    onSuccessVisit={(receipt) =>
                      setSessionVisits((prev) => [receipt, ...prev])
                    }
                  />
                </section>

                {sessionVisits.length > 0 && (
                  <section className="bg-white border border-[#D4E1D9] rounded-2xl p-6 no-print">
                    <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#EBF0EC]">
                      <h2 className="text-sm font-semibold text-[#14201B]">
                        Tercatat pada Sesi Ini
                      </h2>
                      <span className="text-xs font-mono tabular-nums text-[#61736B]">
                        {sessionVisits.length} kunjungan
                      </span>
                    </div>
                    <div className="overflow-x-auto mt-2">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[#EBF0EC] text-xs font-semibold text-[#4A5B53]">
                            <th className="py-2.5 pr-4">Kode</th>
                            <th className="py-2.5 pr-4">Nama Tamu</th>
                            <th className="py-2.5 pr-4">Unit Tujuan</th>
                            <th className="py-2.5 text-right">Jml</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EBF0EC]">
                          {sessionVisits.map((sv) => (
                            <tr key={sv.id}>
                              <td className="py-2.5 pr-4 font-mono text-xs tabular-nums text-[#0D5C43] font-medium whitespace-nowrap">
                                {sv.kodeKunjungan}
                              </td>
                              <td className="py-2.5 pr-4 font-medium text-[#14201B]">
                                {sv.namaLengkap}
                              </td>
                              <td className="py-2.5 pr-4 text-[#4A5B53]">{sv.unitTujuan}</td>
                              <td className="py-2.5 text-right font-mono tabular-nums text-[#14201B]">
                                {sv.jumlahTamu}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Admin / Staff Workspace (Clean Tabbed Architecture, No Images) */
          <div className="max-w-[1200px] mx-auto px-6 py-8 space-y-8">
            {/* Compact Header & 4-Column KPI Strip */}
            <section className="no-print">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#DCE5DF]">
                <div className="flex items-center gap-3.5">
                  <PuskesmasEmblem />
                  <div>
                    <p className="text-xs font-medium text-[#0D5C43]">
                      Panel Pengelola · {institution.namaInstansi}
                    </p>
                    <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold text-[#14201B]">
                      Dashboard Buku Tamu
                    </h1>
                  </div>
                </div>
                <p className="text-xs text-[#61736B] font-mono tabular-nums">
                  {formatHariIniID()}
                </p>
              </div>

              <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#D4E1D9] rounded-xl p-5">
                  <p className="text-xs text-[#61736B]">Kunjungan Hari Ini</p>
                  <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#14201B]">
                    {kpis.todayCount}
                  </p>
                </div>
                <div className="bg-white border border-[#D4E1D9] rounded-xl p-5">
                  <p className="text-xs text-[#61736B]">Sedang Berkunjung</p>
                  <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0D5C43]">
                    {kpis.activeCount}
                  </p>
                </div>
                <div className="bg-white border border-[#D4E1D9] rounded-xl p-5">
                  <p className="text-xs text-[#61736B]">Total Rombongan Tercatat</p>
                  <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#14201B]">
                    {kpis.totalGuests}
                  </p>
                </div>
                <div className="bg-white border border-[#D4E1D9] rounded-xl p-5">
                  <p className="text-xs text-[#61736B]">Rata-Rata Kepuasan</p>
                  <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#14201B]">
                    {kpis.avgScore}
                  </p>
                </div>
              </div>

              {/* Workspace Segmented Tab Bar */}
              <div className="mt-6 flex flex-wrap items-center gap-1 p-1 bg-[#E7EFEA] rounded-xl w-fit">
                {(
                  [
                    ['logbook', 'Daftar Kunjungan'],
                    ['rekap', 'Rekapitulasi & Layanan'],
                    ['kelembagaan', 'Kelembagaan & Petugas'],
                    ['form', 'Input Tamu'],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setAdminTab(tabKey)}
                    className={`px-4 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                      adminTab === tabKey
                        ? 'bg-white text-[#14201B] shadow-xs'
                        : 'text-[#4A5B53] hover:text-[#14201B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            {adminTab === 'logbook' && (
              <section id="daftar-kunjungan" className="scroll-mt-24">
                <VisitLogbook
                  user={user}
                  role={role}
                  visits={visits}
                  sessionVisits={sessionVisits}
                  institution={institution}
                  loading={visitsLoading}
                  onRequestScrollToForm={() => setAdminTab('form')}
                  onRequestLogin={() => setLoginModalOpen(true)}
                />
              </section>
            )}

            {adminTab === 'rekap' && (
              <div className="no-print">
                <AnalyticsAndDirectory
                  visits={visits}
                  surveys={surveys}
                  institution={institution}
                />
              </div>
            )}

            {adminTab === 'kelembagaan' && (
              <div className="space-y-8 no-print">
                {user && role === 'admin' && (
                  <InstitutionEditor user={user} institution={institution} />
                )}
                {user && (
                  <StaffAdminPanel
                    user={user}
                    role={role}
                    staffList={staffList}
                    surveys={surveys}
                  />
                )}
              </div>
            )}

            {adminTab === 'form' && (
              <section id="buku-tamu" ref={formSectionRef} className="max-w-3xl no-print">
                <CheckInForm
                  user={user}
                  onSuccessVisit={(receipt) =>
                    setSessionVisits((prev) => [receipt, ...prev])
                  }
                />
              </section>
            )}
          </div>
        )}
      </main>

      <AdminLoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
      />

      <footer className="bg-white border-t border-[#DCE5DF] py-6 no-print">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#61736B]">
          <p>
            {institution.namaInstansi} · {institution.subjudul}
          </p>
          <p>{institution.alamat}</p>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <BukuTamuApp />
      </ErrorBoundary>
    </MotionConfig>
  );
}
