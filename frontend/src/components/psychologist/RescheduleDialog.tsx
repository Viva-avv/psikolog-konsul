'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import type { Booking, Slot } from '@/lib/types';

const LEAD_MS = 30 * 60_000;

interface Props {
  booking: { id: string; startAt: string; endAt: string; client?: { fullName: string } };
  onClose: () => void;
  onDone: (booking: Booking) => void;
}

/**
 * Moves a confirmed session to an open slot or a new time of the same length. The API refuses clashes with other
 * sessions or time off; the client is notified (time only) and may cancel with a full refund.
 */
export function RescheduleDialog({ booking, onClose, onDone }: Props) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [choice, setChoice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const minutes = Math.round((new Date(booking.endAt).getTime() - new Date(booking.startAt).getTime()) / 60_000);

  useEffect(() => {
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 30 * 86_400_000).toISOString();
    const sameLength = (s: Slot) => Math.round((new Date(s.endAt).getTime() - new Date(s.startAt).getTime()) / 60_000) === minutes;
    api<{ items: Slot[] }>(`/psychologists/me/slots?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      .then((r) =>
        setSlots(r.items.filter((s) => s.status === 'AVAILABLE' && sameLength(s) && new Date(s.startAt).getTime() > Date.now() + LEAD_MS)),
      )
      .catch(() => setSlots([]));
  }, [minutes]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    // Custom times are entered in WIB, like everything shown in the app.
    const body =
      choice === 'custom'
        ? { startAt: new Date(`${f.get('date')}T${f.get('time')}:00+07:00`).toISOString() }
        : { slotId: choice };
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ booking: Booking }>(`/bookings/${booking.id}/reschedule`, { method: 'POST', body });
      onDone(r.booking);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menjadwalkan ulang');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/30 p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="reschedule-title"
        onSubmit={onSubmit}
        onClick={(e) => e.stopPropagation()}
        className="card max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto"
      >
        <div>
          <h2 id="reschedule-title" className="text-lg font-semibold">
            Jadwalkan ulang{booking.client ? ` sesi ${booking.client.fullName}` : ''}
          </h2>
          <p className="text-sm text-slate-600">
            Saat ini: {formatDateTime(booking.startAt)} WIB ({minutes} menit)
          </p>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">Pilih slot kosong Anda ({minutes} menit, sesuai tarif yang dipesan)</legend>
          {slots === null && <p className="text-sm text-slate-500">Memuat slot...</p>}
          {slots?.length === 0 && <p className="text-sm text-slate-500">Tidak ada slot kosong {minutes} menit dalam 30 hari ke depan.</p>}
          <div className="max-h-48 space-y-1 overflow-y-auto">
            {slots?.map((s) => (
              <label key={s.id} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-mint">
                <input type="radio" name="choice" value={s.id} checked={choice === s.id} onChange={() => setChoice(s.id)} />
                {formatDate(s.startAt)}, {formatTime(s.startAt)}–{formatTime(s.endAt)} WIB
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-mint">
            <input type="radio" name="choice" value="custom" checked={choice === 'custom'} onChange={() => setChoice('custom')} />
            Waktu lain (durasi sama)
          </label>
          {choice === 'custom' && (
            <div className="grid grid-cols-2 gap-2 pl-6">
              <label className="text-sm">
                Tanggal
                <input name="date" type="date" required className="input mt-1" />
              </label>
              <label className="text-sm">
                Jam (WIB)
                <input name="time" type="time" required className="input mt-1" />
              </label>
            </div>
          )}
        </fieldset>

        <p className="rounded-2xl bg-sky/60 p-3 text-xs text-slate-700">
          Klien menerima pemberitahuan berisi waktu baru saja (tanpa detail sesi) dan boleh membatalkan dengan
          pengembalian dana penuh. Waktu lama diblokir; buka kembali dari halaman Jadwal bila Anda tetap tersedia.
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Batal
          </button>
          <button type="submit" disabled={busy || !choice} className="btn-primary">
            {busy ? 'Menyimpan...' : 'Jadwalkan ulang'}
          </button>
        </div>
      </form>
    </div>
  );
}
