'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ClientDataGate } from '@/components/psychologist/ClientDataGate';
import { RescheduleDialog } from '@/components/psychologist/RescheduleDialog';
import { ConfirmationBadge, modeLabel } from '@/components/psychologist/SessionControls';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import { WEEKDAYS } from '@/lib/labels';
import type { Booking, OwnProfile, OwnRates, Paginated, PracticeHours, Slot, TimeOff } from '@/lib/types';

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
type Message = { ok: boolean; text: string } | null;

// Same lengths a rate can have (Layanan & Tarif); a client can only book a slot as long as the chosen rate.
const SLOT_DURATIONS = [30, 45, 60, 90, 120];

/** Date + time typed in the form are WIB, the zone every time in the app is shown in. */
const wib = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`);

const SLOT_STATUS: Record<NonNullable<Slot['status']>, { className: string; label: string }> = {
  AVAILABLE: { className: 'border-teal-300 bg-teal-50 text-teal-800', label: 'kosong' },
  HELD: { className: 'border-amber-300 bg-amber-50 text-amber-800', label: 'menunggu pembayaran' },
  BOOKED: { className: 'border-slate-400 bg-slate-200 text-slate-700', label: 'terisi' },
  BLOCKED: { className: 'border-slate-200 bg-slate-50 text-slate-400 line-through', label: 'diblokir' },
};

// Monday first, as most practice weeks are planned.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function Feedback({ message }: { message: Message }) {
  if (!message) return null;
  return (
    <p role={message.ok ? 'status' : 'alert'} className={`text-sm ${message.ok ? 'text-teal-700' : 'text-red-600'}`}>
      {message.text}
    </p>
  );
}

// ---------- Appointments: accept or reschedule ----------

function Appointments({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const [items, setItems] = useState<Booking[] | null>(null);
  const [rescheduling, setRescheduling] = useState<Booking | null>(null);
  const [message, setMessage] = useState<Message>(null);

  const load = useCallback(() => {
    api<Paginated<Booking>>('/psychologists/me/bookings?status=CONFIRMED&when=upcoming&pageSize=50')
      .then((r) => setItems(r.items))
      .catch((e) => setMessage({ ok: false, text: errorText(e, 'Gagal memuat janji') }));
  }, []);
  useEffect(load, [load, refreshKey]);

  async function accept(id: string) {
    setMessage(null);
    try {
      await api(`/bookings/${id}/accept`, { method: 'POST' });
      load();
    } catch (e) {
      setMessage({ ok: false, text: errorText(e, 'Gagal menerima janji') });
    }
  }

  return (
    <section className="card space-y-3" aria-labelledby="appointments-title">
      <h2 id="appointments-title" className="font-semibold">
        Janji mendatang
      </h2>
      {items === null ? (
        <p className="text-sm text-slate-500">Memuat...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-500">Belum ada janji terkonfirmasi.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                <Link href={`/psychologist/sessions/${b.id}`} className="font-semibold hover:underline">
                  {b.client?.fullName}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-slate-500">
                  {formatDateTime(b.startAt)} WIB · {modeLabel(b.mode)}
                  <ConfirmationBadge status={b.status} acceptedAt={b.acceptedAt} />
                </span>
              </span>
              <span className="flex gap-2">
                {!b.acceptedAt && (
                  <button type="button" onClick={() => accept(b.id)} className="btn-primary px-3 py-1.5">
                    Terima
                  </button>
                )}
                {new Date(b.startAt).getTime() > Date.now() && (
                  <button type="button" onClick={() => setRescheduling(b)} className="btn-secondary px-3 py-1.5">
                    Jadwal ulang
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Feedback message={message} />
      {rescheduling && (
        <RescheduleDialog
          booking={rescheduling}
          onClose={() => setRescheduling(null)}
          onDone={() => {
            setRescheduling(null);
            load();
            onChanged();
          }}
        />
      )}
    </section>
  );
}

// ---------- Weekly practice hours ----------

function PracticeHoursEditor({ initial, onOpened }: { initial: PracticeHours | null; onOpened: () => void }) {
  const [hours, setHours] = useState<PracticeHours>(initial ?? { sessionMinutes: 60, breakMinutes: 15, windows: [] });
  const [weeks, setWeeks] = useState(2);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  const update = (i: number, patch: Partial<PracticeHours['windows'][number]>) =>
    setHours((h) => ({ ...h, windows: h.windows.map((w, j) => (j === i ? { ...w, ...patch } : w)) }));

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await fn() });
    } catch (e) {
      setMessage({ ok: false, text: errorText(e, 'Gagal menyimpan') });
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      await api('/psychologists/me/practice-hours', { method: 'PUT', body: hours });
      return 'Jam praktik tersimpan';
    });

  const open = () =>
    run(async () => {
      await api('/psychologists/me/practice-hours', { method: 'PUT', body: hours });
      const r = await api<{ created: number; skipped: number }>('/psychologists/me/slots/open', { method: 'POST', body: { weeks } });
      onOpened();
      return `${r.created} slot dibuka${r.skipped ? `, ${r.skipped} dilewati karena bentrok, sudah ada, atau waktu libur` : ''}.`;
    });

  return (
    <section className="card space-y-4" aria-labelledby="hours-title">
      <div>
        <h2 id="hours-title" className="font-semibold">
          Jam praktik mingguan (WIB)
        </h2>
        <p className="text-sm text-slate-600">
          Atur sekali, lalu buka slot untuk beberapa minggu ke depan. Slot yang bentrok dengan jadwal lain atau waktu libur
          dilewati otomatis.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm sm:max-w-sm">
        <label>
          Durasi sesi
          <select
            value={hours.sessionMinutes}
            onChange={(e) => setHours((h) => ({ ...h, sessionMinutes: Number(e.target.value) }))}
            className="input mt-1"
          >
            {SLOT_DURATIONS.map((m) => (
              <option key={m} value={m}>
                {m} menit
              </option>
            ))}
          </select>
        </label>
        <label>
          Jeda antarsesi
          <select
            value={hours.breakMinutes}
            onChange={(e) => setHours((h) => ({ ...h, breakMinutes: Number(e.target.value) }))}
            className="input mt-1"
          >
            {[0, 10, 15, 30].map((m) => (
              <option key={m} value={m}>
                {m} menit
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="space-y-2">
        {WEEK_ORDER.map((day) => {
          const rows = hours.windows.map((w, i) => ({ w, i })).filter(({ w }) => w.weekday === day);
          return (
            <li key={day} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="w-16 font-semibold">{WEEKDAYS[day]}</span>
              {rows.length === 0 && <span className="text-slate-400">Libur</span>}
              {rows.map(({ w, i }) => (
                <span key={i} className="flex items-center gap-1 rounded-full bg-mint/70 px-2 py-1">
                  <input
                    type="time"
                    value={w.start}
                    onChange={(e) => update(i, { start: e.target.value })}
                    aria-label={`${WEEKDAYS[day]} mulai`}
                    className="rounded bg-transparent"
                  />
                  –
                  <input
                    type="time"
                    value={w.end}
                    onChange={(e) => update(i, { end: e.target.value })}
                    aria-label={`${WEEKDAYS[day]} selesai`}
                    className="rounded bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => setHours((h) => ({ ...h, windows: h.windows.filter((_, j) => j !== i) }))}
                    aria-label={`Hapus jam ${WEEKDAYS[day]} ${w.start}`}
                    className="px-1 text-slate-500 hover:text-red-600"
                  >
                    ×
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={() => setHours((h) => ({ ...h, windows: [...h.windows, { weekday: day, start: '09:00', end: '12:00' }] }))}
                className="text-teal-700 hover:underline"
              >
                + jam
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <button type="button" onClick={save} disabled={busy} className="btn-secondary">
          Simpan jam praktik
        </button>
        <label className="text-sm">
          Buka untuk
          <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} className="input mt-1">
            {[1, 2, 3, 4].map((w) => (
              <option key={w} value={w}>
                {w} minggu ke depan
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={open} disabled={busy || hours.windows.length === 0} className="btn-primary">
          Buka jadwal
        </button>
      </div>
      <Feedback message={message} />
    </section>
  );
}

// ---------- Time off ----------

function TimeOffPanel({ onChanged }: { onChanged: () => void }) {
  const [items, setItems] = useState<TimeOff[]>([]);
  const [conflicts, setConflicts] = useState<Array<{ bookingId: string; startAt: string; status: string }>>([]);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ items: TimeOff[] }>('/psychologists/me/time-off').then((r) => setItems(r.items)).catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const f = new FormData(formEl);
    setBusy(true);
    setMessage(null);
    setConflicts([]);
    try {
      const r = await api<{ closedSlots: number; conflicts: Array<{ bookingId: string; startAt: string; status: string }> }>(
        '/psychologists/me/time-off',
        {
          method: 'POST',
          body: {
            startAt: wib(String(f.get('startDate')), String(f.get('startTime') || '00:00')).toISOString(),
            endAt: wib(String(f.get('endDate')), String(f.get('endTime') || '23:59')).toISOString(),
            label: String(f.get('label') ?? ''),
          },
        },
      );
      formEl.reset();
      setConflicts(r.conflicts);
      setMessage({ ok: true, text: `Waktu libur disimpan; ${r.closedSlots} slot kosong ditutup.` });
      load();
      onChanged();
    } catch (err) {
      setMessage({ ok: false, text: errorText(err, 'Gagal menyimpan waktu libur') });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await api(`/psychologists/me/time-off/${id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setMessage({ ok: false, text: errorText(err, 'Gagal menghapus') });
    }
  }

  return (
    <section className="card space-y-4" aria-labelledby="timeoff-title">
      <div>
        <h2 id="timeoff-title" className="font-semibold">
          Waktu libur
        </h2>
        <p className="text-sm text-slate-600">Slot kosong di rentang ini ditutup dan tidak bisa dibuka atau dipesan.</p>
      </div>
      <form onSubmit={onSubmit} className="grid gap-2 text-sm sm:grid-cols-2">
        <label>
          Mulai
          <span className="mt-1 flex gap-1">
            <input name="startDate" type="date" required aria-label="Tanggal mulai" className="input" />
            <input name="startTime" type="time" aria-label="Jam mulai (WIB)" className="input w-32" />
          </span>
        </label>
        <label>
          Selesai
          <span className="mt-1 flex gap-1">
            <input name="endDate" type="date" required aria-label="Tanggal selesai" className="input" />
            <input name="endTime" type="time" aria-label="Jam selesai (WIB)" className="input w-32" />
          </span>
        </label>
        <label className="sm:col-span-2">
          Keterangan (opsional, mis. &quot;Cuti&quot;)
          <input name="label" maxLength={60} className="input mt-1" />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="btn-primary">
            Blokir waktu
          </button>
        </div>
      </form>
      <Feedback message={message} />
      {conflicts.length > 0 && (
        <div className="rounded-2xl bg-butter/70 p-3 text-sm">
          <p className="font-semibold text-amber-900">Ada {conflicts.length} janji di rentang ini yang perlu dijadwalkan ulang atau dibatalkan:</p>
          <ul className="mt-1 list-inside list-disc">
            {conflicts.map((c) => (
              <li key={c.bookingId}>
                <Link href={`/psychologist/sessions/${c.bookingId}`} className="text-teal-800 underline">
                  {formatDateTime(c.startAt)} WIB
                </Link>
                {c.status === 'PENDING_PAYMENT' && ' (menunggu pembayaran klien)'}
              </li>
            ))}
          </ul>
        </div>
      )}
      {items.length > 0 && (
        <ul className="divide-y divide-slate-100 text-sm">
          {items.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                {formatDateTime(t.startAt)} – {formatDateTime(t.endAt)} WIB
                {t.label && <span className="text-slate-500"> · {t.label}</span>}
              </span>
              <button type="button" onClick={() => remove(t.id)} className="text-sm text-red-600 hover:underline">
                Hapus
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------- Manual slots & calendar ----------

/** Consecutive slots starting at a WIB date/time. */
function buildSlots(date: string, start: string, duration: number, count: number, gap: number) {
  const first = wib(date, start);
  return Array.from({ length: count }, (_, i) => {
    const startAt = new Date(first.getTime() + i * (duration + gap) * 60_000);
    return { startAt: startAt.toISOString(), endAt: new Date(startAt.getTime() + duration * 60_000).toISOString() };
  });
}

function ManualSlots({ onCreated }: { onCreated: () => void }) {
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const payload = buildSlots(
      String(f.get('date')),
      String(f.get('start')),
      Number(f.get('duration')),
      Number(f.get('count')),
      Number(f.get('gap')),
    );
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ created: number }>('/psychologists/me/slots', { method: 'POST', body: { slots: payload } });
      setMessage({ ok: true, text: `${r.created} slot ditambahkan` });
      onCreated();
    } catch (err) {
      setMessage({ ok: false, text: errorText(err, 'Gagal menambah slot') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-3" aria-labelledby="manual-title">
      <h2 id="manual-title" className="font-semibold">
        Tambah slot satu kali
      </h2>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm">
          Tanggal
          <input name="date" type="date" required className="input mt-1" />
        </label>
        <label className="block text-sm">
          Jam mulai (WIB)
          <input name="start" type="time" required defaultValue="09:00" className="input mt-1" />
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <label className="block text-sm">
          Durasi
          <select name="duration" defaultValue="60" className="input mt-1">
            {SLOT_DURATIONS.map((m) => (
              <option key={m} value={m}>
                {m} m
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Jumlah
          <input name="count" type="number" min={1} max={10} defaultValue={3} className="input mt-1" />
        </label>
        <label className="block text-sm">
          Jeda
          <select name="gap" defaultValue="15" className="input mt-1">
            <option value="0">0 m</option>
            <option value="10">10 m</option>
            <option value="15">15 m</option>
            <option value="30">30 m</option>
          </select>
        </label>
      </div>
      <Feedback message={message} />
      <button type="submit" disabled={busy} className="btn-secondary">
        Tambah
      </button>
    </form>
  );
}

function Calendar({ refreshKey }: { refreshKey: number }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [message, setMessage] = useState<Message>(null);

  const load = useCallback(() => {
    api<{ items: Slot[] }>('/psychologists/me/slots')
      .then((r) => setSlots(r.items))
      .catch((e) => setMessage({ ok: false, text: errorText(e, 'Gagal memuat slot') }));
  }, []);
  useEffect(load, [load, refreshKey]);

  const byDay = useMemo(() => {
    const groups = new Map<string, Slot[]>();
    for (const s of slots) groups.set(formatDate(s.startAt), [...(groups.get(formatDate(s.startAt)) ?? []), s]);
    return [...groups.entries()];
  }, [slots]);

  async function act(path: string, method: 'DELETE' | 'POST', fallback: string) {
    setMessage(null);
    try {
      await api(path, { method });
      load();
    } catch (err) {
      setMessage({ ok: false, text: errorText(err, fallback) });
    }
  }

  return (
    <section className="card" aria-labelledby="calendar-title">
      <h2 id="calendar-title" className="mb-4 font-semibold">
        Slot 14 hari ke depan
      </h2>
      <Feedback message={message} />
      {byDay.length === 0 && <p className="text-sm text-slate-500">Belum ada slot.</p>}
      <div className="space-y-4">
        {byDay.map(([day, items]) => (
          <div key={day}>
            <p className="mb-2 text-sm font-medium">{day}</p>
            <div className="flex flex-wrap gap-2">
              {items.map((s) => {
                const st = SLOT_STATUS[s.status!];
                const future = new Date(s.startAt).getTime() > Date.now();
                return (
                  <span key={s.id} className={`inline-flex items-center gap-2 rounded-lg border px-2 py-1 text-xs ${st.className}`}>
                    {s.bookingId ? (
                      <Link href={`/psychologist/sessions/${s.bookingId}`} className="hover:underline">
                        {formatTime(s.startAt)}–{formatTime(s.endAt)}
                      </Link>
                    ) : (
                      <span>
                        {formatTime(s.startAt)}–{formatTime(s.endAt)}
                      </span>
                    )}
                    <span className="sr-only">({st.label})</span>
                    {s.status === 'AVAILABLE' && (
                      <button
                        type="button"
                        onClick={() => act(`/psychologists/me/slots/${s.id}`, 'DELETE', 'Gagal menghapus slot')}
                        aria-label={`Hapus slot ${formatTime(s.startAt)}`}
                        className="hover:text-red-600"
                      >
                        ×
                      </button>
                    )}
                    {s.status === 'BLOCKED' && future && (
                      <button
                        type="button"
                        onClick={() => act(`/psychologists/me/slots/${s.id}/reopen`, 'POST', 'Gagal membuka slot')}
                        className="text-teal-700 hover:underline"
                      >
                        buka lagi
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
        {Object.values(SLOT_STATUS).map((s) => (
          <span key={s.label} className={`rounded border px-2 py-0.5 ${s.className}`}>
            {s.label}
          </span>
        ))}
      </p>
    </section>
  );
}

export default function SchedulePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [rateDurations, setRateDurations] = useState<number[] | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);
  const verified = user?.psychologistProfile?.verificationStatus === 'VERIFIED';

  useEffect(() => {
    api<{ profile: OwnProfile }>('/psychologists/me/profile').then((r) => setProfile(r.profile)).catch(() => undefined);
    api<OwnRates>('/psychologists/me/rates')
      .then((r) => {
        const active = r.services.flatMap((s) => s.rates.filter((x) => x.active).map((x) => x.durationMinutes));
        setRateDurations([...new Set(active)].sort((a, b) => a - b));
      })
      .catch(() => setRateDurations(null));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Jadwal & ketersediaan</h1>
      {!verified && (
        <p className="rounded-2xl bg-butter/70 p-3 text-sm text-slate-800">
          Anda bisa menyiapkan jam praktik sekarang. Slot baru bisa dibuka untuk klien setelah akun disetujui.
        </p>
      )}
      {rateDurations && (
        <p className="rounded-2xl bg-sky/60 p-3 text-sm text-slate-800">
          {rateDurations.length ? (
            <>
              Klien hanya bisa memesan slot yang durasinya sama dengan tarif Anda. Durasi tarif aktif:{' '}
              <strong>{rateDurations.map((d) => `${d} menit`).join(', ')}</strong>.{' '}
            </>
          ) : (
            <>Anda belum punya tarif aktif, jadi slot belum bisa dipesan klien. </>
          )}
          <Link href="/psychologist/services" className="font-semibold underline">
            Layanan & Tarif
          </Link>
        </p>
      )}
      <ClientDataGate>
        <Appointments refreshKey={refreshKey} onChanged={refresh} />
      </ClientDataGate>
      <div className="grid gap-6 lg:grid-cols-2">
        {profile ? <PracticeHoursEditor initial={profile.practiceHours} onOpened={refresh} /> : <div className="card text-sm text-slate-500">Memuat...</div>}
        <TimeOffPanel onChanged={refresh} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
        <ManualSlots onCreated={refresh} />
        <Calendar refreshKey={refreshKey} />
      </div>
    </div>
  );
}
