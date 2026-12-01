'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { RequireRole } from '@/components/RequireRole';
import { AdminNav } from '@/components/AdminNav';
import { PriceBreakdown } from '@/components/PriceBreakdown';
import { api, ApiError } from '@/lib/api';
import { describeFee, formatDateTime, formatIdr, previewQuote } from '@/lib/format';
import { EXAMPLE_RATE, PLUS_NAME } from '@/lib/plus';
import type { FeeSettings } from '@/lib/types';

const EXAMPLE_RATES = [150_000, 250_000, 400_000];

function PlatformFee() {
  const [saved, setSaved] = useState<(FeeSettings & { updatedAt: string | null }) | null>(null);
  const [percent, setPercent] = useState('0');
  const [flat, setFlat] = useState('0');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ fee: FeeSettings & { updatedAt: string | null } }>('/admin/platform-fee')
      .then((r) => {
        setSaved(r.fee);
        setPercent(String(r.fee.feePercentBps / 100));
        setFlat(String(r.fee.feeFlat));
      })
      .catch((e) => setMessage({ ok: false, text: e instanceof ApiError ? e.message : 'Gagal memuat' }));
  }, []);

  const draft: FeeSettings = {
    feePercentBps: Math.round(Number(percent || 0) * 100),
    feeFlat: Math.round(Number(flat || 0)),
  };
  const changed = saved && (draft.feePercentBps !== saved.feePercentBps || draft.feeFlat !== saved.feeFlat);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!confirm(`Simpan biaya platform ${describeFee(draft) ?? 'Rp0 (tanpa biaya)'}? Berlaku untuk pemesanan baru.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ fee: FeeSettings & { updatedAt: string } }>('/admin/platform-fee', { method: 'PUT', body: draft });
      setSaved(r.fee);
      setMessage({ ok: true, text: 'Biaya platform tersimpan. Berlaku untuk pemesanan baru.' });
    } catch (err) {
      if (err instanceof ApiError) setMessage({ ok: false, text: err.details?.map((d) => d.message).join(' ') || err.message });
      else setMessage({ ok: false, text: 'Gagal menyimpan' });
    } finally {
      setBusy(false);
    }
  }

  if (!saved) return <p className="text-sm text-slate-500">{message?.text ?? 'Memuat...'}</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={onSubmit} className="card space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Biaya platform</h1>
          <p className="text-sm text-slate-600">
            Psikolog independen menentukan tarif konsultasinya sendiri. Biaya platform di sini ditambahkan ke tagihan klien
            sebagai baris terpisah bernama <strong>Biaya admin</strong> dan ditampilkan sebelum klien mengonfirmasi
            pemesanan. Sesi gratis tidak dikenai biaya, dan anggota {PLUS_NAME} tidak membayarnya.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Persentase dari tarif (%)
            <input
              type="number"
              min={0}
              max={30}
              step={0.01}
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              className="input mt-1"
            />
          </label>
          <label className="text-sm">
            Nominal tetap per sesi (Rp)
            <input
              type="number"
              min={0}
              max={100_000}
              step={500}
              value={flat}
              onChange={(e) => setFlat(e.target.value)}
              className="input mt-1"
            />
          </label>
        </div>
        <p className="rounded-2xl bg-sky/60 p-3 text-sm text-slate-800">
          Perubahan hanya berlaku untuk <strong>pemesanan baru</strong>. Pemesanan yang sudah dibuat, termasuk yang menunggu
          pembayaran, tetap memakai biaya saat dipesan.
        </p>
        <p className="text-xs text-slate-500">
          Saat ini: {describeFee(saved) ?? 'tanpa biaya platform'}
          {saved.updatedAt && ` · diubah ${formatDateTime(saved.updatedAt)}`}. Setiap perubahan dicatat di audit log.
        </p>
        {message && (
          <p role={message.ok ? 'status' : 'alert'} className={`text-sm ${message.ok ? 'text-teal-700' : 'text-red-600'}`}>
            {message.text}
          </p>
        )}
        <button type="submit" disabled={busy || !changed} className="btn-primary">
          Simpan
        </button>
      </form>

      <section className="card space-y-4" aria-labelledby="fee-preview">
        <h2 id="fee-preview" className="font-semibold">
          Contoh yang dilihat klien
        </h2>
        {EXAMPLE_RATES.map((rate) => (
          <div key={rate}>
            <PriceBreakdown amounts={previewQuote(rate, draft)} feeLabel={describeFee(draft)} className="rounded-2xl bg-mint/50 p-3" />
          </div>
        ))}
      </section>
    </div>
  );
}

function PlusPrice() {
  const [saved, setSaved] = useState<{ price: number; updatedAt: string | null } | null>(null);
  const [fee, setFee] = useState<FeeSettings | null>(null);
  const [price, setPrice] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      api<{ plus: { price: number; updatedAt: string | null } }>('/admin/plus'),
      api<{ fee: FeeSettings }>('/admin/platform-fee'),
    ])
      .then(([p, f]) => {
        setSaved(p.plus);
        setPrice(String(p.plus.price));
        setFee(f.fee);
      })
      .catch((e) => setMessage({ ok: false, text: e instanceof ApiError ? e.message : 'Gagal memuat' }));
  }, []);

  const draft = Math.round(Number(price || 0));
  const adminFee = fee ? previewQuote(EXAMPLE_RATE, fee).platformFee : 0;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!confirm(`Simpan harga ${PLUS_NAME} ${formatIdr(draft)} per 30 hari? Berlaku untuk pembayaran baru.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ plus: { price: number; updatedAt: string } }>('/admin/plus', { method: 'PUT', body: { price: draft } });
      setSaved(r.plus);
      setMessage({ ok: true, text: 'Harga tersimpan. Berlaku untuk pembayaran Plus berikutnya; masa yang sudah dibayar tidak berubah.' });
    } catch (err) {
      if (err instanceof ApiError) setMessage({ ok: false, text: err.details?.map((d) => d.message).join(' ') || err.message });
      else setMessage({ ok: false, text: 'Gagal menyimpan' });
    } finally {
      setBusy(false);
    }
  }

  if (!saved) return message ? <p className="text-sm text-red-600">{message.text}</p> : null;

  return (
    <form onSubmit={onSubmit} className="card mt-6 max-w-2xl space-y-4">
      <div>
        <h2 className="text-xl font-semibold">{PLUS_NAME}</h2>
        <p className="text-sm text-slate-600">
          Langganan 30 hari tanpa perpanjangan otomatis: bebas biaya admin konsultasi dan hiasan tambahan Toples Bersyukur.
          Harga ini masih <strong>harga uji coba</strong>.
        </p>
      </div>
      <label className="block max-w-xs text-sm">
        Harga per 30 hari (Rp)
        <input
          type="number"
          min={1_000}
          max={500_000}
          step={500}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="input mt-1"
        />
      </label>
      <p className="rounded-2xl bg-sky/60 p-3 text-sm text-slate-800">
        {adminFee > 0 ? (
          <>
            Dengan biaya admin sekarang ({formatIdr(adminFee)} untuk tarif {formatIdr(EXAMPLE_RATE)}), anggota baru hemat
            mulai sesi ke-{Math.floor(draft / adminFee) + 1} dalam sebulan. Sebelum menetapkan harga permanen, cek rata-rata
            sesi per anggota dan transaksi yang biayanya ditanggung Ruang Pulih di{' '}
            <Link href="/admin" className="text-teal-700 underline">
              Ringkasan
            </Link>
            .
          </>
        ) : (
          'Biaya admin saat ini Rp0, jadi Plus belum memberi penghematan konsultasi bagi anggota.'
        )}
      </p>
      <p className="text-xs text-slate-500">
        Saat ini: {formatIdr(saved.price)}
        {saved.updatedAt && ` · diubah ${formatDateTime(saved.updatedAt)}`}. Setiap perubahan dicatat di audit log.
      </p>
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-sm ${message.ok ? 'text-teal-700' : 'text-red-600'}`}>
          {message.text}
        </p>
      )}
      <button type="submit" disabled={busy || draft === saved.price} className="btn-primary">
        Simpan
      </button>
    </form>
  );
}

export default function AdminPricingPage() {
  return (
    <RequireRole roles={['ADMIN']}>
      <AdminNav />
      <PlatformFee />
      <PlusPrice />
    </RequireRole>
  );
}
