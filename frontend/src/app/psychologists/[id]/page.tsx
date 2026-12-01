'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { PriceBreakdown } from '@/components/PriceBreakdown';
import { ServiceBadges } from '@/components/ServiceBadges';
import { ServiceConsentText } from '@/components/ServiceConsentText';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDate, formatRupiah, formatTime, modeLabel } from '@/lib/format';
import { SERVICE_INFO } from '@/lib/labels';
import { forClient, fromPriceFor, usePlus } from '@/lib/plus';
import type { Booking, Psychologist, PublicRate, Slot } from '@/lib/types';

const minutesOf = (s: Slot) => Math.round((new Date(s.endAt).getTime() - new Date(s.startAt).getTime()) / 60_000);

/** `rate` is already priced for this client (see forClient). */
function RateOption({ rate, checked, onSelect }: { rate: PublicRate; checked: boolean; onSelect: () => void }) {
  return (
    <label
      className={`flex cursor-pointer items-start justify-between gap-3 rounded-2xl border px-3 py-2 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-teal-400 ${
        checked ? 'border-teal-300 bg-sage' : 'border-slate-200 hover:border-teal-300'
      }`}
    >
      <span className="flex items-start gap-2">
        <input type="radio" name="rate" checked={checked} onChange={onSelect} className="mt-1" />
        <span>
          <span className="block font-semibold text-slate-900">
            {modeLabel(rate.mode)} · {rate.durationMinutes} menit
          </span>
          {rate.platformFee > 0 && (
            <span className="block text-xs text-slate-600">
              Tarif {formatRupiah(rate.sessionFee)} + biaya admin {formatRupiah(rate.platformFee)}
            </span>
          )}
          {(rate.platformFeeWaived ?? 0) > 0 && (
            <span className="block text-xs font-semibold text-teal-800">Tanpa biaya admin (Plus)</span>
          )}
        </span>
      </span>
      <span className="text-right font-extrabold text-slate-900">{formatRupiah(rate.total)}</span>
    </label>
  );
}

export default function PsychologistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const plus = usePlus();
  const [psy, setPsy] = useState<Psychologist | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [rateId, setRateId] = useState<string | null>(null);
  const [slotId, setSlotId] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadPsychologist = useCallback(
    () =>
      api<{ psychologist: Psychologist }>(`/psychologists/${id}`)
        .then((r) => {
          setPsy(r.psychologist);
          return r.psychologist;
        })
        .catch((e: Error) => {
          setError(e.message);
          return null;
        }),
    [id],
  );

  useEffect(() => {
    void loadPsychologist();
    api<{ items: Slot[] }>(`/psychologists/${id}/slots`)
      .then((r) => setSlots(r.items))
      .catch(() => undefined);
  }, [id, loadPsychologist]);

  const rates = useMemo(() => psy?.rates.map((r) => forClient(r, plus)) ?? [], [psy, plus]);
  const rate = rates.find((r) => r.id === rateId) ?? null;
  const slot = slots.find((s) => s.id === slotId) ?? null;

  const slotsByDay = useMemo(() => {
    const groups = new Map<string, Slot[]>();
    for (const s of slots) {
      if (!rate || minutesOf(s) !== rate.durationMinutes) continue;
      const day = formatDate(s.startAt);
      groups.set(day, [...(groups.get(day) ?? []), s]);
    }
    return [...groups.entries()];
  }, [slots, rate]);

  function chooseRate(next: PublicRate) {
    setRateId(next.id);
    setNotice(null);
    // A slot of another length cannot be booked with this rate.
    if (slot && minutesOf(slot) !== next.durationMinutes) setSlotId(null);
  }

  async function book() {
    if (!user) return router.push('/login');
    if (!rate || !slot) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const { booking } = await api<{ booking: Booking }>('/bookings', {
        method: 'POST',
        body: { slotId: slot.id, rateId: rate.id, expectedTotal: rate.total, serviceConsent: consent },
      });
      router.push(`/bookings/${booking.id}`);
    } catch (e) {
      if (!(e instanceof ApiError)) {
        setError('Gagal membuat booking');
      } else if (e.code === 'PRICE_CHANGED' || e.code === 'RATE_UNAVAILABLE') {
        // Show the current prices (and Plus membership); the client confirms again with the new total in view.
        const [fresh] = await Promise.all([loadPsychologist(), refreshUser().catch(() => undefined)]);
        if (!fresh?.rates.some((r) => r.id === rate.id)) setRateId(null);
        setNotice(e.message);
      } else {
        setError(e.message);
        if (e.status === 409) setSlots((prev) => prev.filter((s) => s.id !== slot.id));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (error && !psy) return <p className="text-sm text-red-600">{error}</p>;
  if (!psy) return <p className="text-sm text-slate-500">Memuat...</p>;
  const canBook = !user || user.role === 'USER';
  const fromPrice = fromPriceFor(psy, plus);

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.3fr]">
      <div className="card self-start">
        <h1 className="text-xl font-semibold">{psy.fullName}</h1>
        {psy.title && <p className="text-sm text-slate-500">{psy.title}</p>}
        <p className="mt-2 text-sm">
          {psy.yearsExperience} tahun pengalaman
          {fromPrice !== null && (
            <>
              {' '}
              · mulai <strong>{formatRupiah(fromPrice)}</strong>/sesi
            </>
          )}
        </p>
        <ServiceBadges services={psy.services} />
        <div className="mt-3 flex flex-wrap gap-1">
          {psy.specializations.map((s) => (
            <span key={s.id} className="rounded-full bg-teal-50 px-2 py-0.5 text-xs text-teal-800">
              {s.name}
            </span>
          ))}
        </div>
        {psy.bio && <p className="mt-4 whitespace-pre-line text-sm text-slate-700">{psy.bio}</p>}
      </div>

      <div className="space-y-4">
        <section className="card space-y-3" aria-labelledby="step-rate">
          <h2 id="step-rate" className="font-semibold">
            1. Pilih layanan
          </h2>
          <p className="text-xs text-slate-500">
            {plus
              ? 'Sebagai anggota Ruang Pulih Plus, kamu bebas biaya admin konsultasi. Tarif ditentukan oleh psikolog dan tetap sama.'
              : 'Harga sudah termasuk biaya admin. Tarif ditentukan oleh psikolog.'}
          </p>
          {psy.services.map((service) => {
            const serviceRates = rates.filter((r) => r.service === service);
            if (!serviceRates.length) return null;
            return (
              <fieldset key={service} className="space-y-2">
                <legend className="mb-1 text-sm font-semibold text-slate-700">{SERVICE_INFO[service].label}</legend>
                {serviceRates.map((r) => (
                  <RateOption key={r.id} rate={r} checked={r.id === rateId} onSelect={() => chooseRate(r)} />
                ))}
              </fieldset>
            );
          })}
        </section>

        <section className="card space-y-3" aria-labelledby="step-slot">
          <h2 id="step-slot" className="font-semibold">
            2. Pilih jadwal (WIB)
          </h2>
          {!rate ? (
            <p className="text-sm text-slate-500">Pilih layanan dulu untuk melihat jadwal dengan durasi yang sesuai.</p>
          ) : slotsByDay.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada jadwal {rate.durationMinutes} menit yang tersedia.</p>
          ) : (
            <div className="space-y-4">
              {slotsByDay.map(([day, items]) => (
                <div key={day}>
                  <p className="mb-2 text-sm font-medium text-slate-700">{day}</p>
                  <div className="flex flex-wrap gap-2">
                    {items.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSlotId(s.id)}
                        aria-pressed={slotId === s.id}
                        className={`rounded-lg border px-3 py-1.5 text-sm ${
                          slotId === s.id ? 'border-teal-300 bg-sage font-bold text-slate-900' : 'border-slate-300 hover:border-teal-600'
                        }`}
                      >
                        {formatTime(s.startAt)}–{formatTime(s.endAt)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {rate && slot && (
          <section className="card space-y-4 border-teal-200" aria-labelledby="step-summary">
            <h2 id="step-summary" className="font-semibold">
              3. Ringkasan pemesanan
            </h2>
            <dl className="grid grid-cols-[7rem_1fr] gap-y-1 text-sm">
              <dt className="text-slate-500">Psikolog</dt>
              <dd>{psy.fullName}</dd>
              <dt className="text-slate-500">Layanan</dt>
              <dd>{SERVICE_INFO[rate.service].label}</dd>
              <dt className="text-slate-500">Sesi</dt>
              <dd>
                {modeLabel(rate.mode)} · {rate.durationMinutes} menit
              </dd>
              <dt className="text-slate-500">Jadwal</dt>
              <dd>
                {formatDate(slot.startAt)}, {formatTime(slot.startAt)}–{formatTime(slot.endAt)} WIB
              </dd>
            </dl>
            <PriceBreakdown amounts={rate} className="rounded-2xl bg-mint/60 p-3" />
            {notice && (
              <p role="alert" className="rounded-2xl bg-butter/80 p-3 text-sm text-slate-900">
                {notice}
              </p>
            )}
            {rate.total > 0 && (
              <p className="text-xs text-slate-500">
                Setelah konfirmasi, slot ditahan 15 menit untuk pembayaran. Total ini tidak berubah walaupun tarif psikolog
                diubah kemudian{(rate.platformFeeWaived ?? 0) > 0 ? ' atau masa Plus-mu berakhir' : ''}.
              </p>
            )}
            {!canBook ? (
              <p className="text-sm text-slate-500">Hanya akun pengguna yang dapat melakukan booking.</p>
            ) : (
              <>
                {user && (
                  <div className="space-y-2">
                    <ServiceConsentText psychologist={psy.fullName} />
                    <label className="flex items-start gap-2 text-sm">
                      <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
                      <span>Saya memahami dan menyetujui layanan konseling dengan {psy.fullName}.</span>
                    </label>
                  </div>
                )}
                {error && (
                  <p role="alert" className="text-sm text-red-600">
                    {error}
                  </p>
                )}
                <button type="button" onClick={book} disabled={submitting || (Boolean(user) && !consent)} className="btn-primary w-full">
                  {submitting
                    ? 'Memproses...'
                    : user
                      ? `Konfirmasi pemesanan · ${formatRupiah(rate.total)}`
                      : 'Masuk untuk memesan'}
                </button>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
