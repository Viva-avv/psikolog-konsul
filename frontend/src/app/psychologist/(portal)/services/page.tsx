'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ServicesForm } from '@/components/psychologist/ServicesForm';
import { api, ApiError } from '@/lib/api';
import { describeFee, formatDateTime, formatRupiah, modeLabel, previewQuote } from '@/lib/format';
import { REVIEW_STATUS, SERVICE_INFO } from '@/lib/labels';
import type { OwnProfile, OwnRate, OwnRates, ServiceType } from '@/lib/types';

const DURATIONS = [30, 45, 60, 90, 120];
const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function RateRow({
  rate,
  openSlots,
  busy,
  onUpdate,
  onDelete,
}: {
  rate: OwnRate;
  openSlots: number;
  busy: boolean;
  onUpdate: (id: string, body: { price?: number; active?: boolean }) => void;
  onDelete: (rate: OwnRate) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(String(rate.sessionFee));

  return (
    <li className={`rounded-2xl border p-3 ${rate.active ? 'border-slate-200 bg-white' : 'border-dashed border-slate-300 bg-slate-50'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">
            {modeLabel(rate.mode)} · {rate.durationMinutes} menit
            {!rate.active && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">Nonaktif</span>}
          </p>
          <p className="text-sm text-slate-600">
            Tarif Anda <strong className="text-slate-900">{formatRupiah(rate.sessionFee)}</strong> · klien membayar{' '}
            <strong className="text-slate-900">{formatRupiah(rate.total)}</strong>
            {rate.platformFee > 0 && <span className="text-slate-500"> (termasuk biaya platform {formatRupiah(rate.platformFee)})</span>}
          </p>
          <p className="text-xs text-slate-500">Diubah {formatDateTime(rate.updatedAt)}</p>
          {rate.active && openSlots === 0 && (
            <p className="mt-1 text-xs text-amber-800">
              Belum ada slot {rate.durationMinutes} menit dalam 14 hari ke depan, jadi tarif ini belum bisa dipesan.{' '}
              <Link href="/psychologist/schedule" className="underline">
                Buka jadwal
              </Link>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing((v) => !v)} disabled={busy} className="btn-secondary px-3 py-1.5">
            Ubah tarif
          </button>
          <button
            type="button"
            onClick={() => onUpdate(rate.id, { active: !rate.active })}
            disabled={busy}
            className="btn-secondary px-3 py-1.5"
          >
            {rate.active ? 'Nonaktifkan' : 'Aktifkan'}
          </button>
          <button type="button" onClick={() => onDelete(rate)} disabled={busy} className="rounded-full px-3 py-1.5 text-sm text-red-700 hover:bg-blush">
            Hapus
          </button>
        </div>
      </div>
      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdate(rate.id, { price: Number(price) });
            setEditing(false);
          }}
          className="mt-3 flex flex-wrap items-end gap-2"
        >
          <label className="text-sm">
            Tarif baru (Rp)
            <input
              type="number"
              min={0}
              max={10_000_000}
              step={1000}
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="input mt-1 w-44"
            />
          </label>
          <button type="submit" disabled={busy} className="btn-primary px-3 py-2">
            Simpan
          </button>
          <p className="w-full text-xs text-slate-500">Hanya berlaku untuk pemesanan baru. Pemesanan yang sudah ada tetap memakai tarif lama.</p>
        </form>
      )}
    </li>
  );
}

function AddRateForm({
  service,
  fee,
  busy,
  onAdd,
}: {
  service: ServiceType;
  fee: OwnRates['fee'];
  busy: boolean;
  onAdd: (body: { service: ServiceType; mode: 'VIDEO' | 'CHAT'; durationMinutes: number; price: number }) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<'VIDEO' | 'CHAT'>('VIDEO');
  const [duration, setDuration] = useState(60);
  const [price, setPrice] = useState('');
  const amount = Number(price || 0);
  const preview = previewQuote(amount, fee);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (await onAdd({ service, mode, durationMinutes: duration, price: amount })) setPrice('');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2 rounded-2xl bg-mint/50 p-3">
      <p className="text-sm font-semibold">Tambah tarif</p>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label>
          Mode
          <select value={mode} onChange={(e) => setMode(e.target.value as 'VIDEO' | 'CHAT')} className="input mt-1 w-36">
            <option value="VIDEO">Video call</option>
            <option value="CHAT">Chat</option>
          </select>
        </label>
        <label>
          Durasi
          <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="input mt-1 w-32">
            {DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d} menit
              </option>
            ))}
          </select>
        </label>
        <label>
          Tarif Anda (Rp)
          <input
            type="number"
            min={0}
            max={10_000_000}
            step={1000}
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="250000"
            className="input mt-1 w-40"
          />
        </label>
        <button type="submit" disabled={busy || price === ''} className="btn-primary">
          Tambah
        </button>
      </div>
      {price !== '' && (
        <p className="text-sm text-slate-700" aria-live="polite">
          Klien membayar <strong>{formatRupiah(preview.total)}</strong>
          {preview.platformFee > 0 && ` (tarif ${formatRupiah(preview.sessionFee)} + biaya platform ${formatRupiah(preview.platformFee)})`}
          {amount === 0 && ' · sesi gratis tidak dikenai biaya platform'}
        </p>
      )}
    </form>
  );
}

function RatesManager({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<OwnRates | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<OwnRates>('/psychologists/me/rates')
      .then(setData)
      .catch((e) => setMessage({ ok: false, text: errorText(e, 'Gagal memuat tarif') }));
  }, []);
  useEffect(load, [load, refreshKey]);

  async function run(fn: () => Promise<OwnRates>, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      setData(await fn());
      setMessage({ ok: true, text: success });
      return true;
    } catch (e) {
      setMessage({ ok: false, text: errorText(e, 'Gagal menyimpan tarif') });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <section className="card text-sm text-slate-500">{message?.text ?? 'Memuat tarif...'}</section>;
  const feeText = describeFee(data.fee);

  return (
    <section className="card space-y-4" aria-labelledby="rates-title">
      <div>
        <h2 id="rates-title" className="font-semibold">
          Tarif konsultasi
        </h2>
        <p className="text-sm text-slate-600">
          Anda menentukan tarif per layanan, mode, dan durasi. Klien hanya bisa memesan slot yang durasinya sama dengan
          tarif, dan melihat total yang harus dibayar sebelum mengonfirmasi.
        </p>
      </div>
      <ul className="space-y-1 rounded-2xl bg-sky/50 p-3 text-sm text-slate-800">
        <li>
          Biaya layanan platform:{' '}
          <strong>{feeText ? `${feeText} per sesi berbayar` : 'saat ini tidak ada'}</strong>. Biaya ini ditetapkan Ruang Pulih,
          ditambahkan ke tagihan klien, dan tidak mengurangi tarif Anda. Klien anggota Ruang Pulih Plus tidak membayar biaya
          ini; tarif Anda tetap sama.
        </li>
        <li>Perubahan tarif hanya berlaku untuk pemesanan baru. Pemesanan yang sudah dibuat tetap memakai tarif saat dipesan.</li>
      </ul>

      {data.services.length === 0 && (
        <p className="text-sm text-slate-600">Pilih layanan di atas terlebih dahulu, lalu atur tarifnya di sini.</p>
      )}

      {data.services.map((s) => (
        <div key={s.type} className="space-y-3 rounded-3xl border border-slate-100 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{SERVICE_INFO[s.type].label}</h3>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${REVIEW_STATUS[s.status].className}`}>
              {REVIEW_STATUS[s.status].label}
            </span>
          </div>
          {s.status !== 'APPROVED' && (
            <p className="text-xs text-slate-600">Tarif bisa disiapkan sekarang, tetapi baru tampil dan bisa dipesan setelah layanan ini disetujui.</p>
          )}
          {s.rates.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada tarif.</p>
          ) : (
            <ul className="space-y-2">
              {s.rates.map((r) => (
                <RateRow
                  key={`${r.id}-${r.updatedAt}`}
                  rate={r}
                  openSlots={data.openSlotsByDuration[r.durationMinutes] ?? 0}
                  busy={busy}
                  onUpdate={(id, body) =>
                    void run(
                      () => api<OwnRates>(`/psychologists/me/rates/${id}`, { method: 'PATCH', body }),
                      body.price !== undefined ? 'Tarif diperbarui untuk pemesanan baru' : 'Status tarif diperbarui',
                    )
                  }
                  onDelete={(rate) => {
                    if (!confirm(`Hapus tarif ${modeLabel(rate.mode)} ${rate.durationMinutes} menit? Pemesanan yang sudah ada tidak terpengaruh.`)) return;
                    void run(() => api<OwnRates>(`/psychologists/me/rates/${rate.id}`, { method: 'DELETE' }), 'Tarif dihapus');
                  }}
                />
              ))}
            </ul>
          )}
          <AddRateForm
            service={s.type}
            fee={data.fee}
            busy={busy}
            onAdd={(body) => run(() => api<OwnRates>('/psychologists/me/rates', { method: 'POST', body }), 'Tarif ditambahkan')}
          />
        </div>
      ))}
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-sm ${message.ok ? 'text-teal-700' : 'text-red-600'}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}

export default function ServicesAndRatesPage() {
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    api<{ profile: OwnProfile }>('/psychologists/me/profile').then((r) => setProfile(r.profile)).catch(() => undefined);
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Layanan & Tarif</h1>
      {profile ? (
        <ServicesForm
          profile={profile}
          onSaved={(p) => {
            setProfile(p);
            setRefreshKey((k) => k + 1);
          }}
        />
      ) : (
        <p className="text-sm text-slate-500">Memuat...</p>
      )}
      <RatesManager refreshKey={refreshKey} />
    </div>
  );
}
