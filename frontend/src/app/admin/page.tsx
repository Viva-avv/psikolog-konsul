'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { RequireRole } from '@/components/RequireRole';
import { AdminNav } from '@/components/AdminNav';
import { api } from '@/lib/api';
import { formatIdr } from '@/lib/format';
import { PLUS_NAME } from '@/lib/plus';

interface PlusReport {
  activeMembers: number;
  membersInPeriod: number;
  revenueSettled: number;
  purchasesSettled: number;
  memberSessionsPaid: number;
  averageSessionsPerMember: number | null;
  adminFeesWaived: number;
}

interface Summary {
  periodDays: number;
  usersByRole: Record<string, number>;
  psychologistsByVerification: Record<string, number>;
  bookingsByStatus: Record<string, number>;
  revenueSettled: number;
  platformFeesSettled: number;
  pendingRefunds: number;
  openCrisisIncidents: number;
  crisisIncidentsByRisk: Record<string, number>;
  plus: PlusReport;
}

function Stat({ label, value, href, alert }: { label: string; value: string | number; href?: string; alert?: boolean }) {
  const body = (
    <div className={`card ${alert ? 'border-red-300 bg-red-50' : ''}`}>
      <p className="text-xs uppercase text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${alert ? 'text-red-700' : ''}`}>{value}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function Breakdown({ title, data }: { title: string; data: Record<string, number> }) {
  const entries = Object.entries(data);
  return (
    <div className="card">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      {entries.length === 0 ? (
        <p className="text-sm text-slate-400">Tidak ada data</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {entries.map(([k, v]) => (
            <li key={k} className="flex justify-between">
              <span className="text-slate-600">{k}</span>
              <strong>{v}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PlusTrial({ plus, days }: { plus: PlusReport; days: number }) {
  const balance = plus.revenueSettled - plus.adminFeesWaived;
  const absorbed = plus.memberSessionsPaid + plus.purchasesSettled;
  return (
    <section className="card space-y-3" aria-labelledby="plus-trial">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="plus-trial" className="font-semibold">
          {PLUS_NAME} (uji coba)
        </h2>
        <Link href="/admin/pricing" className="text-sm text-teal-700 hover:underline">
          Atur harga Plus
        </Link>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        {[
          ['Anggota aktif', String(plus.activeMembers)],
          [`Rata-rata sesi berbayar per anggota (${days} hari)`, plus.averageSessionsPerMember?.toLocaleString('id-ID') ?? '–'],
          [`Pendapatan Plus ${days} hari`, formatIdr(plus.revenueSettled)],
          [`Biaya admin dibebaskan ${days} hari`, formatIdr(plus.adminFeesWaived)],
          ['Selisih sebelum biaya transaksi', formatIdr(balance)],
          ['Transaksi tanpa biaya admin', String(absorbed)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-slate-50 p-3">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className={`mt-1 text-lg font-bold ${label.startsWith('Selisih') && balance < 0 ? 'text-red-700' : ''}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-slate-600">
        {plus.membersInPeriod} anggota aktif dalam {days} hari terakhir memesan {plus.memberSessionsPaid} sesi berbayar tanpa
        biaya admin. Biaya payment gateway untuk {absorbed} transaksi tersebut ({plus.memberSessionsPaid} sesi +{' '}
        {plus.purchasesSettled} pembayaran Plus) tetap ditanggung Ruang Pulih dan tidak tercatat di sini: kalikan dengan tarif
        MDR Midtrans per metode, lalu bandingkan dengan selisih di atas sebelum menetapkan harga permanen.
      </p>
    </section>
  );
}

function Overview() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Summary>('/admin/reports/summary')
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="text-sm text-slate-500">Memuat...</p>;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Insiden krisis terbuka"
          value={data.openCrisisIncidents}
          href="/admin/crisis"
          alert={data.openCrisisIncidents > 0}
        />
        <Stat
          label="Menunggu verifikasi"
          value={data.psychologistsByVerification.PENDING ?? 0}
          href="/admin/verification"
        />
        <Stat label="Refund tertunda" value={data.pendingRefunds} href="/admin/refunds" alert={data.pendingRefunds > 0} />
        <Stat label={`Pendapatan ${data.periodDays} hari`} value={formatIdr(data.revenueSettled)} />
      </div>
      <p className="-mt-2 text-sm text-slate-600">
        Dari pendapatan tersebut, {formatIdr(data.platformFeesSettled)} adalah biaya platform (biaya admin); sisanya tarif
        psikolog. Pembayaran {PLUS_NAME} dihitung terpisah di bawah.{' '}
        <Link href="/admin/pricing" className="text-teal-700 hover:underline">
          Atur biaya platform
        </Link>
      </p>
      <PlusTrial plus={data.plus} days={data.periodDays} />
      <div className="grid gap-4 md:grid-cols-3">
        <Breakdown title="Pengguna per role" data={data.usersByRole} />
        <Breakdown title={`Booking ${data.periodDays} hari (status)`} data={data.bookingsByStatus} />
        <Breakdown title={`Insiden krisis ${data.periodDays} hari (risiko)`} data={data.crisisIncidentsByRisk} />
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <RequireRole roles={['ADMIN']}>
      <AdminNav />
      <Overview />
    </RequireRole>
  );
}
