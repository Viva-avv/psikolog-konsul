'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ClientDataGate } from '@/components/psychologist/ClientDataGate';
import { RescheduleDialog } from '@/components/psychologist/RescheduleDialog';
import { ConfirmationBadge, StartSessionButton, modeLabel } from '@/components/psychologist/SessionControls';
import { SummaryView } from '@/components/SummaryView';
import { api, ApiError } from '@/lib/api';
import { formatDateTime, formatRupiah, formatTime } from '@/lib/format';
import { PROGRESS_LABEL, SERVICE_INFO } from '@/lib/labels';
import { useNow } from '@/lib/use-now';
import type { AssessmentSummary, Booking, NoteProgress, SessionNote } from '@/lib/types';

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

type Draft = Pick<SessionNote, 'content' | 'progress' | 'followUp' | 'clientSummary'>;
const EMPTY: Draft = { content: '', progress: null, followUp: '', clientSummary: '' };
const AUTOSAVE_MS = 1_500;

/**
 * Internal note (progress, follow-up) is for the psychologist only and locks on finalise. The client summary is a
 * separate text that the client can read only after it is explicitly shared, and it locks once shared.
 */
function NotesEditor({ booking, now }: { booking: Booking; now: number }) {
  const [note, setNote] = useState<SessionNote | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const saved = useRef<Draft>(EMPTY);
  const [saveState, setSaveState] = useState<{ kind: 'idle' | 'saving' | 'saved' | 'error'; text?: string }>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const internalLocked = note?.status === 'FINAL';
  const summaryLocked = Boolean(note?.sharedAt);
  const started = new Date(booking.startAt).getTime() <= now;

  const apply = useCallback((n: SessionNote | null) => {
    setNote(n);
    const values = n ? { content: n.content, progress: n.progress, followUp: n.followUp, clientSummary: n.clientSummary } : EMPTY;
    saved.current = values;
    setDraft(values);
  }, []);

  useEffect(() => {
    api<{ note: SessionNote | null }>(`/bookings/${booking.id}/notes`)
      .then((r) => apply(r.note))
      .catch((e) => setError(errorText(e, 'Gagal memuat catatan')))
      .finally(() => setLoaded(true));
  }, [booking.id, apply]);

  const pendingChanges = useCallback((): Partial<Draft> => {
    const changes: Partial<Draft> = {};
    if (!internalLocked) {
      if (draft.content !== saved.current.content) changes.content = draft.content;
      if (draft.progress !== saved.current.progress) changes.progress = draft.progress;
      if (draft.followUp !== saved.current.followUp) changes.followUp = draft.followUp;
    }
    if (!summaryLocked && draft.clientSummary !== saved.current.clientSummary) changes.clientSummary = draft.clientSummary;
    return changes;
  }, [draft, internalLocked, summaryLocked]);

  const save = useCallback(async () => {
    const changes = pendingChanges();
    if (!Object.keys(changes).length) return;
    setSaveState({ kind: 'saving' });
    try {
      const r = await api<{ note: SessionNote }>(`/bookings/${booking.id}/notes`, { method: 'PUT', body: changes });
      saved.current = { ...saved.current, ...changes };
      setNote(r.note);
      setSaveState({ kind: 'saved', text: `Draf tersimpan ${formatTime(r.note.updatedAt)}` });
    } catch (e) {
      setSaveState({ kind: 'error', text: errorText(e, 'Gagal menyimpan draf') });
      throw e;
    }
  }, [booking.id, pendingChanges]);

  useEffect(() => {
    if (!loaded || !Object.keys(pendingChanges()).length) return;
    const t = setTimeout(() => void save().catch(() => undefined), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [loaded, pendingChanges, save]);

  async function act(path: 'finalize' | 'share', question: string) {
    if (!confirm(question)) return;
    setBusy(true);
    setError(null);
    try {
      await save();
      const r = await api<{ note: SessionNote }>(`/bookings/${booking.id}/notes/${path}`, { method: 'POST' });
      apply(r.note);
    } catch (e) {
      setError(errorText(e, 'Gagal memproses'));
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) return <div className="card text-sm text-slate-500">Memuat catatan...</div>;

  return (
    <div className="space-y-4">
      <section className="card space-y-3" aria-labelledby="internal-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="internal-title" className="font-semibold">
            🔒 Catatan internal
          </h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${internalLocked ? 'bg-teal-100 text-teal-900' : 'bg-slate-100 text-slate-700'}`}>
            {internalLocked ? `Final · ${formatDateTime(note!.finalizedAt!)}` : 'Draf'}
          </span>
        </div>
        <p className="text-xs text-slate-500">Hanya Anda yang dapat membaca. Terenkripsi; setiap akses tercatat.</p>
        <label className="block text-sm">
          Observasi & perkembangan
          <textarea
            value={draft.content}
            onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))}
            readOnly={internalLocked}
            maxLength={10_000}
            rows={8}
            className="input mt-1 read-only:bg-slate-50"
          />
        </label>
        <fieldset className="text-sm">
          <legend className="mb-1">Perkembangan klien</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PROGRESS_LABEL) as NoteProgress[]).map((p) => (
              <label
                key={p}
                className={`flex items-center gap-2 rounded-full border px-3 py-1 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-teal-400 ${draft.progress === p ? 'border-teal-400 bg-sage font-bold' : 'border-slate-200'}`}
              >
                <input
                  type="radio"
                  name="progress"
                  className="sr-only"
                  disabled={internalLocked}
                  checked={draft.progress === p}
                  onChange={() => setDraft((d) => ({ ...d, progress: p }))}
                />
                {PROGRESS_LABEL[p]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm">
          Tindak lanjut (fokus sesi berikutnya, tugas, rujukan)
          <textarea
            value={draft.followUp}
            onChange={(e) => setDraft((d) => ({ ...d, followUp: e.target.value }))}
            readOnly={internalLocked}
            maxLength={3_000}
            rows={3}
            className="input mt-1 read-only:bg-slate-50"
          />
        </label>
        {!internalLocked && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs ${saveState.kind === 'error' ? 'text-red-600' : 'text-slate-500'}`} aria-live="polite">
              {saveState.kind === 'saving' ? 'Menyimpan...' : saveState.text ?? (note ? `Terakhir disimpan ${formatDateTime(note.updatedAt)}` : 'Draf tersimpan otomatis')}
            </span>
            <span className="flex gap-2">
              <button type="button" onClick={() => void save().catch(() => undefined)} className="btn-secondary">
                Simpan draf
              </button>
              <button
                type="button"
                disabled={busy || !started || !draft.content.trim()}
                title={started ? undefined : 'Bisa difinalisasi setelah sesi dimulai'}
                onClick={() => act('finalize', 'Finalisasi catatan? Catatan internal, perkembangan, dan tindak lanjut tidak bisa diubah lagi.')}
                className="btn-primary"
              >
                Finalisasi
              </button>
            </span>
          </div>
        )}
      </section>

      <section className="card space-y-3 border-sky bg-sky/20" aria-labelledby="client-summary-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="client-summary-title" className="font-semibold">
            Ringkasan untuk klien
          </h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${summaryLocked ? 'bg-teal-100 text-teal-900' : 'bg-white text-slate-700'}`}>
            {summaryLocked ? `Dibagikan ${formatDateTime(note!.sharedAt!)}` : 'Belum dibagikan'}
          </span>
        </div>
        <p className="text-xs text-slate-600">
          Terpisah dari catatan internal. Klien hanya bisa membacanya setelah Anda menekan &quot;Bagikan&quot;. Gunakan bahasa
          yang mudah dipahami klien: hal yang dibahas, latihan, dan langkah berikutnya.
        </p>
        <textarea
          value={draft.clientSummary}
          onChange={(e) => setDraft((d) => ({ ...d, clientSummary: e.target.value }))}
          readOnly={summaryLocked}
          maxLength={5_000}
          rows={5}
          aria-labelledby="client-summary-title"
          className="input read-only:bg-white/60"
        />
        {!summaryLocked && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy || !started || !draft.clientSummary.trim()}
              title={started ? undefined : 'Bisa dibagikan setelah sesi dimulai'}
              onClick={() => act('share', 'Bagikan ringkasan ini ke klien? Setelah dibagikan, ringkasan tidak bisa diubah.')}
              className="btn-primary"
            >
              Bagikan ke klien
            </button>
          </div>
        )}
      </section>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

function SessionDetail() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const now = useNow(30_000);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [summary, setSummary] = useState<AssessmentSummary | null>(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ booking: Booking }>(`/bookings/${bookingId}`)
      .then((r) => {
        setBooking(r.booking);
        if (['CONFIRMED', 'COMPLETED'].includes(r.booking.status) && r.booking.hasSharedSummary) {
          api<{ summary: AssessmentSummary }>(`/bookings/${bookingId}/summary`)
            .then((s) => setSummary(s.summary))
            .catch(() => setSummary(null));
        }
      })
      .catch((e) => setError(errorText(e, 'Gagal memuat sesi')));
  }, [bookingId]);
  useEffect(load, [load]);

  async function action(path: 'complete' | 'cancel' | 'accept', question?: string) {
    if (question && !confirm(question)) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ booking: Booking }>(`/bookings/${bookingId}/${path}`, { method: 'POST' });
      setBooking({ ...r.booking });
    } catch (e) {
      setError(errorText(e, 'Terjadi kesalahan'));
    } finally {
      setBusy(false);
    }
  }

  if (!booking) return <p className="text-sm text-slate-500">{error ?? 'Memuat...'}</p>;
  const started = new Date(booking.startAt).getTime() <= now;
  const ended = new Date(booking.endAt).getTime() <= now;
  const canNote = booking.status === 'CONFIRMED' || booking.status === 'COMPLETED';

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <div className="space-y-4 self-start">
        <section className="card space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-xl font-semibold">
                {booking.client ? (
                  <Link href={`/psychologist/clients/${booking.client.id}`} className="hover:underline">
                    {booking.client.fullName}
                  </Link>
                ) : (
                  'Klien'
                )}
              </h1>
              <p className="text-sm text-slate-600">
                {formatDateTime(booking.startAt)} – {formatTime(booking.endAt)} WIB · {modeLabel(booking.mode)}
              </p>
              <p className="text-sm text-slate-600">
                {booking.service && `${SERVICE_INFO[booking.service].short} · `}Tarif Anda {formatRupiah(booking.sessionFee)}
                <span className="text-slate-500"> (dikunci saat dipesan)</span>
              </p>
            </div>
            <ConfirmationBadge status={booking.status} acceptedAt={booking.acceptedAt} />
          </div>

          <p className="text-sm">
            <span className="text-slate-500">Persetujuan layanan: </span>
            {booking.serviceConsent && !booking.serviceConsent.revokedAt ? (
              <span className="text-teal-800">diberikan {formatDateTime(booking.serviceConsent.grantedAt)}</span>
            ) : (
              <span className="font-semibold text-amber-800">belum ada, minta klien menyetujui sebelum sesi</span>
            )}
          </p>
          {booking.rescheduledAt && (
            <p className="text-xs text-slate-500">Dijadwalkan ulang {formatDateTime(booking.rescheduledAt)}</p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <StartSessionButton booking={booking} now={now} />
            {booking.status === 'CONFIRMED' && !booking.acceptedAt && !ended && (
              <button type="button" onClick={() => action('accept')} disabled={busy} className="btn-secondary">
                Terima
              </button>
            )}
            {booking.status === 'CONFIRMED' && !started && (
              <button type="button" onClick={() => setRescheduling(true)} disabled={busy} className="btn-secondary">
                Jadwalkan ulang
              </button>
            )}
            {booking.status === 'CONFIRMED' && started && (
              <button type="button" onClick={() => action('complete')} disabled={busy} className="btn-secondary">
                Tandai selesai
              </button>
            )}
            {(booking.status === 'COMPLETED' || (canNote && now > new Date(booking.sessionClosesAt).getTime())) && (
              <Link href={`/session/${booking.id}`} className="btn-secondary">
                Riwayat chat sesi
              </Link>
            )}
          </div>
          {booking.status === 'CONFIRMED' && !started && (
            <button
              type="button"
              onClick={() => action('cancel', 'Batalkan sesi ini? Klien akan menerima pengembalian dana.')}
              disabled={busy}
              className="text-sm text-red-600 hover:underline"
            >
              Batalkan sesi
            </button>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </section>

        <section className="card">
          {summary ? (
            <>
              <p className="mb-2 text-xs font-medium uppercase text-slate-500">Ringkasan pra-asesmen (dibagikan klien)</p>
              <SummaryView summary={summary} />
            </>
          ) : (
            <p className="text-sm text-slate-500">Klien tidak membagikan ringkasan pra-asesmen.</p>
          )}
        </section>
      </div>

      {canNote ? (
        <NotesEditor booking={booking} now={now} />
      ) : (
        <p className="card text-sm text-slate-500">Catatan tersedia untuk sesi yang terkonfirmasi.</p>
      )}

      {rescheduling && (
        <RescheduleDialog
          booking={booking}
          onClose={() => setRescheduling(false)}
          onDone={(b) => {
            setRescheduling(false);
            setBooking(b);
          }}
        />
      )}
    </div>
  );
}

export default function SessionDetailPage() {
  return (
    <ClientDataGate>
      <SessionDetail />
    </ClientDataGate>
  );
}
