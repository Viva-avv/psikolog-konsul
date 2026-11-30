'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ClientDataGate } from '@/components/psychologist/ClientDataGate';
import { RescheduleDialog } from '@/components/psychologist/RescheduleDialog';
import { ConfirmationBadge, StartSessionButton, modeLabel, relativeTime } from '@/components/psychologist/SessionControls';
import { api, ApiError, hasClientDataClearance } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import { PROGRESS_LABEL, REVIEW_STATUS, SERVICE_DOCUMENTS, SERVICE_INFO } from '@/lib/labels';
import { useNow } from '@/lib/use-now';
import type { Agenda, AgendaItem, OwnProfile, VerificationDocument, VerificationStatus } from '@/lib/types';

const VERIFICATION: Record<VerificationStatus, { label: string; className: string }> = {
  PENDING: { label: 'Menunggu verifikasi', className: 'bg-butter text-amber-900' },
  VERIFIED: { label: 'Terverifikasi', className: 'bg-teal-100 text-teal-900' },
  REJECTED: { label: 'Ditolak', className: 'bg-red-100 text-red-700' },
};

// ---------- New accounts: verification status & what is still missing ----------

function Onboarding({ profile, documents }: { profile: OwnProfile; documents: VerificationDocument[] }) {
  const { user } = useAuth();
  const status = VERIFICATION[profile.verificationStatus];
  const usable = documents.filter((d) => d.status !== 'REJECTED').map((d) => d.type);
  const docsUploaded =
    profile.requestedServices.length > 0 &&
    profile.requestedServices.every((s) => SERVICE_DOCUMENTS[s.type].every((r) => r.anyOf.some((t) => usable.includes(t))));
  const reviewed = profile.requestedServices.some((s) => s.status === 'APPROVED');

  const steps = [
    { done: Boolean(user?.emailVerified), text: 'Verifikasi email aktif', href: '/psychologist/security' },
    {
      done: Boolean(profile.title && profile.bio && profile.specializations.length),
      text: 'Lengkapi profil profesional (gelar, bio, spesialisasi)',
      href: '/psychologist/profile',
    },
    { done: profile.requestedServices.length > 0, text: 'Pilih layanan yang akan Anda berikan', href: '/psychologist/services' },
    { done: docsUploaded, text: 'Unggah dokumen izin sesuai layanan', href: '/psychologist/documents' },
    {
      done: profile.requestedServices.some((s) => s.activeRates > 0),
      text: 'Atur tarif per layanan, mode, dan durasi',
      href: '/psychologist/services',
    },
    { done: Boolean(user?.twoFactorEnabled), text: 'Aktifkan verifikasi dua langkah', href: '/psychologist/security' },
    {
      done: reviewed,
      text: 'Tim Ruang Pulih mencocokkan identitas Anda dan memeriksa izin ke penerbit',
      href: null,
    },
  ];

  return (
    <section className="card space-y-4" aria-labelledby="onboarding-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="onboarding-title" className="text-lg font-semibold">
          Status verifikasi profesi
        </h2>
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${status.className}`}>{status.label}</span>
      </div>
      <p className="text-sm text-slate-600">
        Anda sudah bisa melengkapi profil dan jadwal. Data klien terbuka setelah akun disetujui dan verifikasi dua
        langkah aktif.
      </p>
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={s.text} className="flex items-start gap-3 text-sm">
            <span
              aria-hidden
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${s.done ? 'bg-teal-100 text-teal-900' : 'bg-slate-100 text-slate-600'}`}
            >
              {s.done ? '✓' : i + 1}
            </span>
            <span className={s.done ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-900'}>
              {s.href && !s.done ? (
                <Link href={s.href} className="hover:underline">
                  {s.text}
                </Link>
              ) : (
                s.text
              )}
              <span className="sr-only">{s.done ? ' (selesai)' : ' (belum)'}</span>
            </span>
          </li>
        ))}
      </ol>
      {profile.requestedServices.some((s) => s.status === 'REJECTED' && s.reviewNote) && (
        <div className="rounded-2xl bg-blush/50 p-3 text-sm text-red-800">
          {profile.requestedServices
            .filter((s) => s.status === 'REJECTED' && s.reviewNote)
            .map((s) => (
              <p key={s.type}>
                {SERVICE_INFO[s.type].label}: {s.reviewNote}
              </p>
            ))}
        </div>
      )}
    </section>
  );
}

// ---------- Agenda ----------

function NextClient({
  item,
  now,
  onAccept,
  onReschedule,
}: {
  item: NonNullable<Agenda['next']>;
  now: number;
  onAccept: (id: string) => void;
  onReschedule: (item: AgendaItem) => void;
}) {
  const { prep } = item;
  const checklist = [
    {
      ok: Boolean(prep.serviceConsent),
      label: 'Persetujuan layanan',
      detail: prep.serviceConsent
        ? `Diberikan ${formatDateTime(prep.serviceConsent.grantedAt)}`
        : 'Belum ada. Minta klien menyetujui di halaman booking-nya sebelum sesi dimulai.',
    },
    {
      ok: Boolean(prep.goals),
      label: 'Tujuan konseling',
      detail: prep.goals ?? 'Belum dicatat. Tambahkan di profil klien setelah disepakati bersama.',
    },
    {
      ok: true,
      label: prep.previous ? `Tindak lanjut sesi ${formatDate(prep.previous.startAt)}` : 'Sesi pertama',
      detail: prep.previous
        ? [prep.previous.progress && `Perkembangan: ${PROGRESS_LABEL[prep.previous.progress]}.`, prep.previous.followUp || 'Tidak ada tindak lanjut tercatat.']
            .filter(Boolean)
            .join(' ')
        : 'Kenali kebutuhan klien, jelaskan batas kerahasiaan, dan sepakati tujuan.',
    },
    {
      ok: true,
      label: 'Ringkasan pra-asesmen',
      detail: prep.hasSharedSummary ? 'Dibagikan klien. Baca di halaman sesi.' : 'Tidak dibagikan klien.',
    },
  ];

  return (
    <section
      className="card space-y-4 border-teal-200 bg-linear-to-br from-white to-mint/60"
      aria-labelledby="next-label next-title"
    >
      <p id="next-label" className="text-xs font-bold uppercase tracking-wide text-teal-800">
        Klien berikutnya
      </p>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="next-title" className="text-2xl font-extrabold text-slate-900">
            <Link href={`/psychologist/clients/${item.client.id}`} className="hover:underline">
              {item.client.fullName}
            </Link>
          </h2>
          <p className="mt-1 text-slate-700">
            {formatDate(item.startAt)}, {formatTime(item.startAt)}–{formatTime(item.endAt)} WIB ·{' '}
            <strong>{relativeTime(item.startAt, item.endAt, now)}</strong>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {modeLabel(item.mode)} · Sesi ke-{prep.sessionNumber} <ConfirmationBadge status={item.status} acceptedAt={item.acceptedAt} />
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <StartSessionButton booking={item} now={now} />
          {!item.acceptedAt && (
            <button type="button" onClick={() => onAccept(item.id)} className="btn-secondary">
              Terima
            </button>
          )}
          {new Date(item.startAt).getTime() > now && (
            <button type="button" onClick={() => onReschedule(item)} className="btn-secondary">
              Jadwalkan ulang
            </button>
          )}
          <Link href={`/psychologist/sessions/${item.id}`} className="btn-secondary">
            Catatan
          </Link>
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-900">Yang perlu disiapkan</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {checklist.map((c) => (
            <li key={c.label} className="rounded-2xl bg-white/80 p-3 text-sm ring-1 ring-slate-100">
              <p className="flex items-center gap-2 font-semibold text-slate-900">
                <span aria-hidden className={c.ok ? 'text-teal-700' : 'text-amber-700'}>
                  {c.ok ? '●' : '▲'}
                </span>
                {c.label}
                {!c.ok && <span className="sr-only">(perlu perhatian)</span>}
              </p>
              <p className="mt-1 whitespace-pre-line text-slate-600">{c.detail}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function ActionList({
  title,
  items,
  empty,
  action,
}: {
  title: string;
  items: AgendaItem[];
  empty: string;
  action: (item: AgendaItem) => ReactNode;
}) {
  return (
    <section className="card space-y-2">
      <h2 className="font-semibold">
        {title} {items.length > 0 && <span className="text-sm font-normal text-slate-500">({items.length})</span>}
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                <strong>{b.client.fullName}</strong>
                <span className="block text-slate-500">
                  {formatDateTime(b.startAt)} WIB · {modeLabel(b.mode)}
                </span>
              </span>
              {action(b)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AgendaView() {
  const now = useNow(30_000);
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [rescheduling, setRescheduling] = useState<AgendaItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Agenda>('/psychologists/me/agenda')
      .then(setAgenda)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Gagal memuat agenda'));
  }, []);
  useEffect(load, [load]);

  const accept = (id: string) => {
    setError(null);
    api(`/bookings/${id}/accept`, { method: 'POST' })
      .then(load)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Gagal menerima janji'));
  };

  if (!agenda) return <p className="text-sm text-slate-500">{error ?? 'Memuat agenda...'}</p>;

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {agenda.next ? (
        <NextClient item={agenda.next} now={now} onAccept={accept} onReschedule={setRescheduling} />
      ) : (
        <section className="card text-sm text-slate-600">
          Belum ada sesi terkonfirmasi berikutnya.{' '}
          <Link href="/psychologist/schedule" className="text-teal-700 hover:underline">
            Buka jadwal praktik
          </Link>{' '}
          agar klien bisa memesan.
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card" aria-labelledby="today-title">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="today-title" className="font-semibold">
              Agenda hari ini
            </h2>
            <button type="button" onClick={load} className="text-sm text-teal-700 hover:underline">
              Muat ulang
            </button>
          </div>
          {agenda.today.length === 0 ? (
            <p className="text-sm text-slate-500">Tidak ada sesi hari ini.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {agenda.today.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex items-start gap-3">
                    <span className="w-14 shrink-0 text-lg font-extrabold text-slate-900">{formatTime(b.startAt)}</span>
                    <div>
                      <Link href={`/psychologist/sessions/${b.id}`} className="font-semibold hover:underline">
                        {b.client.fullName}
                      </Link>
                      <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                        s.d. {formatTime(b.endAt)} · {modeLabel(b.mode)}
                        <ConfirmationBadge status={b.status} acceptedAt={b.acceptedAt} />
                      </p>
                    </div>
                  </div>
                  <StartSessionButton booking={b} now={now} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <ActionList
            title="Menunggu konfirmasi Anda"
            items={agenda.awaitingAcceptance}
            empty="Semua janji sudah Anda terima."
            action={(b) => (
              <span className="flex gap-2">
                <button type="button" onClick={() => accept(b.id)} className="btn-primary px-3 py-1.5">
                  Terima
                </button>
                <button type="button" onClick={() => setRescheduling(b)} className="btn-secondary px-3 py-1.5">
                  Jadwal ulang
                </button>
              </span>
            )}
          />
          {agenda.timeOffConflicts.length > 0 && (
            <ActionList
              title="Bentrok dengan waktu libur"
              items={agenda.timeOffConflicts}
              empty=""
              action={(b) => (
                <button type="button" onClick={() => setRescheduling(b)} className="btn-secondary px-3 py-1.5">
                  Jadwal ulang
                </button>
              )}
            />
          )}
          <ActionList
            title="Catatan belum selesai"
            items={agenda.notesToFinish}
            empty="Semua catatan 30 hari terakhir sudah final."
            action={(b) => (
              <Link href={`/psychologist/sessions/${b.id}`} className="btn-secondary px-3 py-1.5">
                {b.noteStatus === 'DRAFT' ? 'Lanjutkan draf' : 'Tulis catatan'}
              </Link>
            )}
          />
        </div>
      </div>

      {rescheduling && (
        <RescheduleDialog
          booking={rescheduling}
          onClose={() => setRescheduling(null)}
          onDone={() => {
            setRescheduling(null);
            load();
          }}
        />
      )}
    </div>
  );
}

export default function PsychologistDashboardPage() {
  const { user, refreshUser } = useAuth();
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [documents, setDocuments] = useState<VerificationDocument[]>([]);
  const cleared = hasClientDataClearance(user);

  useEffect(() => {
    // Picks up an approval that happened since sign-in.
    refreshUser().catch(() => undefined);
    api<{ profile: OwnProfile }>('/psychologists/me/profile').then((r) => setProfile(r.profile)).catch(() => undefined);
    api<{ items: VerificationDocument[] }>('/psychologists/me/documents').then((r) => setDocuments(r.items)).catch(() => undefined);
  }, [refreshUser]);

  const pendingServices = profile?.requestedServices.filter((s) => s.status === 'PENDING') ?? [];
  const bookable = profile?.requestedServices.some((s) => s.status === 'APPROVED' && s.activeRates > 0) ?? true;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Halo, {user?.fullName.split(' ')[0]}</h1>
        <p className="text-sm text-slate-600">{formatDate(new Date().toISOString())}</p>
      </div>
      {!cleared && profile && <Onboarding profile={profile} documents={documents} />}
      {cleared && !bookable && (
        <p className="rounded-2xl bg-butter/70 p-3 text-sm text-slate-800">
          Profil Anda belum tampil ke klien karena belum ada tarif aktif untuk layanan yang disetujui.{' '}
          <Link href="/psychologist/services" className="font-semibold underline">
            Atur tarif
          </Link>
        </p>
      )}
      {cleared && pendingServices.length > 0 && (
        <p className="rounded-2xl bg-sky/60 p-3 text-sm text-slate-700">
          {pendingServices.map((s) => SERVICE_INFO[s.type].label).join(', ')}: {REVIEW_STATUS.PENDING.label.toLowerCase()}.
          Layanan ini belum ditawarkan ke klien.
        </p>
      )}
      <ClientDataGate>
        <AgendaView />
      </ClientDataGate>
    </div>
  );
}
