import React, { useMemo } from 'react';
import { Clock, MapPin, Phone } from 'lucide-react';
import {
  type InstitutionProfile,
  KATEGORI_TAMU_LIST,
  type SurveyRecord,
  UNIT_TUJUAN_LIST,
  type VisitRecord,
} from '../types';

interface AnalyticsAndDirectoryProps {
  visits: VisitRecord[];
  surveys: SurveyRecord[];
  institution: InstitutionProfile;
}

export const AnalyticsAndDirectory: React.FC<AnalyticsAndDirectoryProps> = ({
  visits,
  surveys,
  institution,
}) => {
  const unitStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of UNIT_TUJUAN_LIST) counts.set(u, 0);
    for (const v of visits) {
      counts.set(v.unitTujuan, (counts.get(v.unitTujuan) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([unit, count]) => ({ unit, count }))
      .sort((a, b) => b.count - a.count);
  }, [visits]);

  const kategoriStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const k of KATEGORI_TAMU_LIST) counts.set(k, 0);
    for (const v of visits) {
      counts.set(v.kategoriTamu, (counts.get(v.kategoriTamu) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([kategori, count]) => ({
      kategori,
      count,
    }));
  }, [visits]);

  const maxUnitCount = Math.max(1, ...unitStats.map((s) => s.count));

  const avgRating = useMemo(() => {
    if (surveys.length === 0) return null;
    const sum = surveys.reduce((acc, s) => acc + s.rating, 0);
    return (sum / surveys.length).toFixed(1);
  }, [surveys]);

  return (
    <div className="space-y-10">
      {/* Rekapitulasi Sebaran Kunjungan */}
      <section id="rekapitulasi" className="scroll-mt-24">
        <div className="mb-6">
          <h2 className="text-2xl font-semibold text-[#14201B]">
            Rekapitulasi Unit Tujuan & Kategori Tamu
          </h2>
          <p className="text-sm text-[#4A5B53] mt-1">
            Distribusi kunjungan tercatat berdasarkan unit pelayanan yang dituju di Puskesmas Kebonagung.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Unit Breakdown */}
          <div className="lg:col-span-7 bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#EBF0EC]">
              <h3 className="text-base font-semibold text-[#14201B]">
                Kunjungan per Unit Layanan
              </h3>
              <span className="text-xs font-mono tabular-nums text-[#61736B]">
                Total {visits.length} catatan
              </span>
            </div>

            {visits.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm text-[#4A5B53]">
                  Belum ada data sebaran unit yang dapat ditampilkan.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3.5">
                {unitStats.map(({ unit, count }) => {
                  const pct = Math.round((count / maxUnitCount) * 100);
                  return (
                    <div key={unit}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-[#14201B] truncate pr-4">
                          {unit}
                        </span>
                        <span className="font-mono tabular-nums text-[#4A5B53] shrink-0">
                          {count}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#EEF3F0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0D5C43] rounded-full transition-all duration-300"
                          style={{ width: `${count === 0 ? 0 : Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Category Breakdown + Satisfaction */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8 flex-1">
              <h3 className="text-base font-semibold text-[#14201B] pb-4 border-b border-[#EBF0EC]">
                Kategori Tamu
              </h3>
              <dl className="divide-y divide-[#EBF0EC] mt-2">
                {kategoriStats.map(({ kategori, count }) => (
                  <div
                    key={kategori}
                    className="py-3 flex items-center justify-between gap-4 text-sm"
                  >
                    <dt className="text-[#31413A]">{kategori}</dt>
                    <dd className="font-mono font-medium tabular-nums text-[#14201B]">
                      {count}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8">
              <h3 className="text-base font-semibold text-[#14201B]">
                Indeks Kepuasan Resepsionis
              </h3>
              <div className="mt-4 flex items-baseline gap-3">
                <span className="text-3xl font-semibold font-mono tabular-nums text-[#0D5C43]">
                  {avgRating ?? '—'}
                </span>
                <span className="text-xs text-[#61736B]">
                  {avgRating
                    ? `/ 5.0 dari ${surveys.length} penilaian tamu`
                    : 'Belum ada penilaian tamu yang masuk'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Informasi Layanan Puskesmas (Tanpa Gambar) */}
      <section id="unit-layanan" className="scroll-mt-24">
        <div className="bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8">
          <p className="text-xs font-medium text-[#0D5C43] mb-1.5">
            Informasi Kelembagaan · {institution.subjudul}
          </p>
          <h2 className="text-xl font-semibold text-[#14201B]">
            {institution.namaInstansi}
          </h2>

          <dl className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-5 pt-5 border-t border-[#EBF0EC] text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#0D5C43] mt-0.5 shrink-0" />
              <div>
                <dt className="text-xs font-medium text-[#61736B]">Alamat Lokasi</dt>
                <dd className="text-[#14201B] mt-0.5">{institution.alamat}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-[#0D5C43] mt-0.5 shrink-0" />
              <div>
                <dt className="text-xs font-medium text-[#61736B]">Jam Operasional Tamu</dt>
                <dd className="text-[#14201B] mt-0.5 tabular-nums">
                  {institution.jamLayanan}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-[#0D5C43] mt-0.5 shrink-0" />
              <div>
                <dt className="text-xs font-medium text-[#61736B]">Layanan & Kontak Resmi</dt>
                <dd className="text-[#14201B] mt-0.5">
                  {institution.layananDarurat}
                  {(institution.telepon || institution.email) && (
                    <span className="block text-xs text-[#61736B] mt-1 font-mono">
                      {[institution.telepon, institution.email].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </dd>
              </div>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
};
