'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RequireRole } from '@/components/RequireRole';
import { PlusBadge } from '@/components/PlusBadge';
import { PriceBreakdown } from '@/components/PriceBreakdown';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatFullDate, formatIdr, previewQuote } from '@/lib/format';
import { EXAMPLE_RATE, forClient, PLUS_BENEFIT, PLUS_NAME, plusComparison } from '@/lib/plus';
import { openSnap, SNAP_NOT_CONFIGURED, snapConfigured } from '@/lib/snap';
import type { PlusStatus } from '@/lib/types';

function Membership({ status, onUpdate }: { status: PlusStatus; onUpdate: (s: PlusStatus) => void }) {
  const { refreshUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const price = formatIdr(status.price);

  async function sync(purchaseId: string) {
    try {
      const r = await api<{ plus: PlusStatus }>(`/plus/purchases/${purchaseId}/sync`, { method: 'POST' });
      onUpdate(r.plus);
      await refreshUser();
    } catch {
      // The payment notification still updates the membership; the page shows it on the next visit.
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!snapConfigured()) return setError(SNAP_NOT_CONFIGURED);
    setBusy(true);
    setError(null);
    try {
      const { purchaseId, token } = await api<{ purchaseId: string; token: string }>('/plus/checkout', { method: 'POST' });
      await openSnap(token, {
        onSuccess: () => sync(purchaseId),
        onPending: () => sync(purchaseId),
        onClose: () => sync(purchaseId),
        onError: () => {
          setError('Pembayaran gagal, silakan coba metode lain.');
          setBusy(false);
        },
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Gagal memulai pembayaran');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-3xl bg-white/80 p-4 text-sm text-slate-700">
      {status.active && status.activeUntil ? (
        <>
          <p className="flex flex-wrap items-center gap-2 text-base font-extrabold text-slate-900">
            <PlusBadge /> Aktif sampai {formatFullDate(status.activeUntil)}
          </p>
          {status.savings.amount > 0 && (
            <p>
              Sejauh ini kamu tidak membayar biaya admin {formatIdr(status.savings.amount)} untuk {status.savings.sessions} sesi.
            </p>
          )}
        </>
      ) : (
        <p className="text-base font-extrabold text-slate-900">Kamu belum berlangganan Plus.</p>
      )}
      <p>
        Tidak diperpanjang otomatis: kamu tidak akan ditagih lagi kecuali memilih{' '}
        {status.active ? 'Perpanjang' : 'Berlangganan'} sendiri.
      </p>
      {status.canExtend ? (
        <>
          <button type="button" onClick={pay} disabled={busy} className="btn-primary">
            {busy
              ? 'Memproses...'
              : status.pending
                ? `Lanjutkan pembayaran · ${formatIdr(status.pending.amount)}`
                : `${status.active ? 'Perpanjang' : 'Berlangganan'} ${status.periodDays} hari · ${price}`}
          </button>
          {status.active && (
            <p className="text-xs text-slate-600">
              Masa baru dimulai setelah masa sekarang berakhir, jadi tidak ada hari yang hilang.
            </p>
          )}
        </>
      ) : (
        <p className="text-xs text-slate-600">
          Masa berikutnya sudah dibayar. Perpanjangan bisa dilakukan lagi saat sisa masanya {status.periodDays} hari atau
          kurang.
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

function Comparison({ status }: { status: PlusStatus }) {
  const example = previewQuote(EXAMPLE_RATE, status.fee);
  const adminFee = example.platformFee;

  if (adminFee === 0) {
    return (
      <p className="text-sm text-slate-700">
        Saat ini belum ada biaya admin konsultasi, jadi Plus belum memberi penghematan untuk sesi. Kamu tetap bisa
        memakainya untuk menghias Toples Bersyukur.
      </p>
    );
  }

  const rows = [1, 2, 3].map((n) => plusComparison(status.price, adminFee, n));
  const percent = status.fee.feePercentBps > 0;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-left text-sm">
          <caption className="mb-2 text-left text-xs text-slate-600">
            Contoh tarif psikolog {formatIdr(EXAMPLE_RATE)} per sesi dengan biaya admin {formatIdr(adminFee)}
            {percent ? ' (biaya admin mengikuti tarif, jadi bisa berbeda per psikolog)' : ''}.
          </caption>
          <thead className="text-xs text-slate-600">
            <tr>
              <th scope="col" className="py-1 pr-3 font-semibold">
                Konsultasi per bulan
              </th>
              <th scope="col" className="py-1 pr-3 font-semibold">
                Biaya admin tanpa Plus
              </th>
              <th scope="col" className="py-1 pr-3 font-semibold">
                Dengan Plus
              </th>
              <th scope="col" className="py-1 font-semibold">
                Hasilnya
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.sessions}>
                <th scope="row" className="py-2 pr-3 font-semibold text-slate-900">
                  {r.sessions} sesi
                </th>
                <td className="py-2 pr-3">{formatIdr(r.withoutPlus)}</td>
                <td className="py-2 pr-3">{formatIdr(r.withPlus)} langganan</td>
                <td className={`py-2 font-semibold ${r.saving > 0 ? 'text-teal-800' : 'text-slate-700'}`}>
                  {r.saving > 0
                    ? `Hemat ${formatIdr(r.saving)} dengan Plus`
                    : r.saving < 0
                      ? `Tanpa Plus lebih hemat ${formatIdr(-r.saving)}`
                      : 'Sama saja'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-slate-700">
        Kalau kamu konsultasi {rows[0].saving < 0 ? 'sekali sebulan, tanpa Plus lebih hemat' : 'rutin, Plus bisa lebih hemat'}.
        Tarif psikolog tetap sama dengan atau tanpa Plus.
      </p>
    </div>
  );
}

function PlusPage() {
  const [status, setStatus] = useState<PlusStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ plus: PlusStatus }>('/plus')
      .then((r) => setStatus(r.plus))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Gagal memuat'));
  }, []);
  useEffect(load, [load]);

  if (!status) return <p className="text-sm text-slate-500">{error ?? 'Memuat...'}</p>;
  const example = previewQuote(EXAMPLE_RATE, status.fee);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <p className="text-sm">
        <Link href="/profile" className="text-teal-800 hover:underline">
          ← Profil
        </Link>
      </p>

      <section
        aria-labelledby="plus-title"
        className="space-y-4 rounded-[32px] border border-white/70 bg-linear-to-br from-[#efe9fa] via-blush/60 to-butter/80 p-6 shadow-sm sm:p-8"
      >
        <div>
          <h1 id="plus-title" className="text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {PLUS_NAME}
          </h1>
          <p className="mt-2 max-w-xl text-slate-700">
            Langganan opsional untuk kamu yang rutin konsultasi atau ingin Toples Bersyukur yang lebih personal. Fitur utama
            Ruang Pulih tetap bisa dipakai tanpa Plus.
          </p>
        </div>
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-3xl font-extrabold text-slate-900">{formatIdr(status.price)}</span>
          <span className="text-slate-700">per bulan ({status.periodDays} hari)</span>
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold text-slate-700">Harga uji coba</span>
        </p>
        <Membership status={status} onUpdate={setStatus} />
      </section>

      <section aria-labelledby="plus-benefits" className="card space-y-4">
        <h2 id="plus-benefits" className="text-lg font-extrabold text-slate-900">
          Yang kamu dapat
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-3xl bg-mint/70 p-4">
            <p className="font-extrabold text-slate-900">{PLUS_BENEFIT}</p>
            <p className="mt-1 text-sm text-slate-700">
              Biaya admin tidak ditagih untuk sesi yang kamu pesan selama Plus aktif. Yang dihapus hanya biaya platform;
              tarif jasa psikolog tetap sama.
            </p>
          </div>
          <div className="rounded-3xl bg-[#efe9fa] p-4">
            <p className="font-extrabold text-slate-900">Hias Toples Bersyukur</p>
            <p className="mt-1 text-sm text-slate-700">
              Tema Langit Senja, motif kertas origami, dan pita di tutup toples. Pilih lewat tombol <em>Hias toples</em> di
              beranda.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="plus-checkout" className="card space-y-4">
        <h2 id="plus-checkout" className="text-lg font-extrabold text-slate-900">
          Contoh di halaman pembayaran
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-sm font-semibold text-slate-700">Tanpa Plus</p>
            <PriceBreakdown amounts={example} className="rounded-2xl bg-slate-50 p-3" />
          </div>
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
              Anggota <PlusBadge />
            </p>
            <PriceBreakdown amounts={forClient(example, true)} className="rounded-2xl bg-mint/60 p-3" />
          </div>
        </div>
        <p className="text-xs text-slate-600">
          Untuk sesi yang sama, di luar biaya langganan. Total yang tampil sebelum konfirmasi adalah total yang dibayar;
          Ruang Pulih tidak menambahkan biaya per metode pembayaran.
        </p>
      </section>

      <section aria-labelledby="plus-fit" className="card space-y-3">
        <h2 id="plus-fit" className="text-lg font-extrabold text-slate-900">
          Apakah Plus cocok untukmu?
        </h2>
        <Comparison status={status} />
      </section>

      <section aria-labelledby="plus-faq" className="card space-y-4 text-sm text-slate-700">
        <h2 id="plus-faq" className="text-lg font-extrabold text-slate-900">
          Yang perlu kamu tahu
        </h2>
        <div>
          <h3 className="font-bold text-slate-900">Tetap gratis tanpa Plus</h3>
          <p className="mt-1">
            Menulis dan membaca semua catatan Toples Bersyukur, memilih bentuk dan warna kertas, cerita dengan AI pendamping,
            pantau suasana hati, game relaksasi, dan tes Temukan Dirimu.
          </p>
        </div>
        <div>
          <h3 className="font-bold text-slate-900">Kalau langganan berakhir</h3>
          <p className="mt-1">
            Semua catatanmu tetap bisa dibaca. Toples kembali ke tampilan klasik, dan pilihan hiasanmu tersimpan kalau nanti
            berlangganan lagi. Sesi yang dipesan selama Plus aktif tetap tanpa biaya admin.
          </p>
        </div>
        <div>
          <h3 className="font-bold text-slate-900">Pembayaran</h3>
          <p className="mt-1">
            Dibayar sekali untuk {status.periodDays} hari lewat Midtrans dan tidak diperpanjang otomatis. Total yang tampil
            adalah total yang kamu bayar.
          </p>
        </div>
      </section>

      {status.purchases.length > 0 && (
        <section aria-labelledby="plus-history" className="card space-y-3">
          <h2 id="plus-history" className="text-lg font-extrabold text-slate-900">
            Riwayat langganan
          </h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {status.purchases.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {p.startsAt && p.endsAt ? `${formatFullDate(p.startsAt)} – ${formatFullDate(p.endsAt)}` : formatFullDate(p.createdAt)}
                </span>
                <span className="font-semibold text-slate-900">
                  {formatIdr(p.amount)} · {p.status === 'REFUNDED' ? 'Dikembalikan' : 'Lunas'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function RuangPulihPlusPage() {
  return (
    <RequireRole roles={['USER']}>
      <PlusPage />
    </RequireRole>
  );
}
