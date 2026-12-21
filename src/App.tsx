import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  Clock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import {
  fetchInstitution,
  fetchStaffList,
  fetchSurveys,
  fetchVisits,
  logoutAccount,
} from './api';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AnalyticsAndDirectory } from './components/AnalyticsAndDirectory';
import { CheckInForm, type SessionVisitReceipt } from './components/CheckInForm';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InstitutionEditor } from './components/InstitutionEditor';
import { QrCodeCard } from './components/QrCodeCard';
import { StaffAdminPanel } from './components/StaffAdminPanel';
import { VisitLogbook } from './components/VisitLogbook';
import {
  type AppUser,
  DEFAULT_INSTITUTION_PROFILE,
  type InstitutionProfile,
  type StaffMember,
  type SurveyRecord,
  type UserRole,
  type VisitRecord,
} from './types';
import { formatHariIniID, isSameDay } from './utils/formatters';

type AdminTab = 'logbook' | 'rekap' | 'kelembagaan' | 'form';

function PuskesmasEmblem({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const sizeClass = size === 'sm' ? 'w-8 h-8' : 'w-11 h-11';
  return (
    <img
      src="/assets/aistudio/Logo_Pacigtan_26f6ba19.jpg"
      alt="Logo Kabupaten Pacitan"
      className={`${sizeClass} object-contain shrink-0 bg-white rounded-lg p-0.5 border border-[#DCE5DF]`}
    />
  );
}

function BukuTamuApp() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [role, setRole] = useState<UserRole>('guest');
  const [loginModalOpen, setLoginModalOpen] = useState(false);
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

  // 0. Public Institutional Profile Auto-Sync (initial + 60s + tab focus)
  useEffect(() => {
    let active = true;
    const loadInstitution = () => {
      if (document.visibilityState === 'hidden') return;
      fetchInstitution()
        .then((profile) => {
          if (active && profile) {
            setInstitution(profile);
            document.title = `Buku Tamu ${profile.namaInstansi} — Kab. Pacitan`;
          }
        })
        .catch(() => {
          // Retain clean default profile if API unreachable temporarily
        });
    };

    loadInstitution();
    const instInterval = window.setInterval(loadInstitution, 60_000);
    document.addEventListener('visibilitychange', loadInstitution);
    return () => {
      active = false;
      window.clearInterval(instInterval);
      document.removeEventListener('visibilitychange', loadInstitution);
    };
  }, []);

  const refreshAdminWorkspace = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setVisitsLoading(true);
      try {
        const [visitRows, surveyRows] = await Promise.all([
          fetchVisits(150),
          fetchSurveys(),
        ]);
        setVisits(visitRows);
        setSurveys(surveyRows);
        if (user.role === 'admin') {
          const staffRows = await fetchStaffList();
          setStaffList(staffRows);
        }
      } catch {
        // Errors handled gracefully by UI state
      } finally {
        if (!silent) setVisitsLoading(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (!user) {
      setRole('guest');
      setVisits([]);
      setSurveys([]);
      setStaffList([]);
      setVisitsLoading(false);
      return;
    }

    setRole(user.role);
    refreshAdminWorkspace(false);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshAdminWorkspace(true);
      }
    };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshAdminWorkspace(true);
      }
    }, 15_000);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user, refreshAdminWorkspace]);

  const handleTopBarAuthClick = () => {
    if (user) {
      logoutAccount();
      setUser(null);
      setRole('guest');
      setAdminTab('logbook');
    } else {
      setLoginModalOpen(true);
    }
  };

  const isPrivilegedView = Boolean(user && (role === 'admin' || role === 'staff'));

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
      {/* Top Bar */}
      <header className="bg-white/95 backdrop-blur-xs border-b border-[#DCE5DF] sticky top-0 z-30 no-print">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#buku-tamu"
            className="inline-flex items-center gap-2.5 font-editorial text-lg font-bold tracking-tight text-[#14201B] whitespace-nowrap shrink-0 max-w-[300px]"
          >
            <PuskesmasEmblem size="sm" />
            <span className="truncate">{institution.namaInstansi}</span>
          </a>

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
                <a
                  href="#kode-qr"
                  className="hover:text-[#14201B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Kode QR
                </a>
              </>
            )}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleTopBarAuthClick}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] transition-colors whitespace-nowrap shrink-0"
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

                {/* Live QR Code Card directly on the front page */}
                <QrCodeCard institution={institution} />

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
          /* Admin / Staff Workspace */
          <div className="max-w-[1200px] mx-auto px-6 py-8 space-y-8">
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
                  onRefresh={() => {
                    void refreshAdminWorkspace(false);
                  }}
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
                  <InstitutionEditor
                    institution={institution}
                    onInstitutionUpdated={(updated) => setInstitution(updated)}
                  />
                )}
                {user && (
                  <StaffAdminPanel
                    user={user}
                    role={role}
                    staffList={staffList}
                    surveys={surveys}
                    onStaffChanged={() => {
                      void refreshAdminWorkspace(false);
                    }}
                  />
                )}
              </div>
            )}

            {adminTab === 'form' && (
              <section id="buku-tamu" ref={formSectionRef} className="max-w-3xl no-print">
                <CheckInForm
                  user={user}
                  onSuccessVisit={(receipt) => {
                    setSessionVisits((prev) => [receipt, ...prev]);
                    void refreshAdminWorkspace(true);
                  }}
                />
              </section>
            )}
          </div>
        )}
      </main>

      <AdminLoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onAuthenticated={(authenticatedUser) => {
          setUser(authenticatedUser);
          setRole(authenticatedUser.role);
        }}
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
