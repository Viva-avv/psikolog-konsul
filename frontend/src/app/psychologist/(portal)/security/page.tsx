'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Pager } from '@/components/AdminNav';
import { IDLE_LOCK_MINUTES } from '@/components/IdleLock';
import { ClientDataGate } from '@/components/psychologist/ClientDataGate';
import { EmailVerificationCard, TwoFactorSettings } from '@/components/TwoFactorSettings';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime } from '@/lib/format';
import { ACCESS_ACTION_LABEL } from '@/lib/labels';
import type { AccessLogEntry, Paginated } from '@/lib/types';

const PAGE_SIZE = 20;

function AccessLog() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<AccessLogEntry> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Paginated<AccessLogEntry>>(`/psychologists/me/access-log?page=${page}&pageSize=${PAGE_SIZE}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Gagal memuat riwayat akses'));
  }, [page]);
  useEffect(load, [load]);

  return (
    <section className="card" aria-labelledby="access-title">
      <h2 id="access-title" className="font-semibold">
        Riwayat akses data klien
      </h2>
      <p className="mb-3 text-sm text-slate-600">
        Setiap kali Anda membuka agenda, profil klien, catatan, ringkasan, atau ruang sesi, aksesnya dicatat di sini dan
        di audit log platform. Jika ada akses yang tidak Anda kenali, segera ganti kata sandi dan hubungi tim kami.
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {data && data.items.length === 0 && <p className="text-sm text-slate-500">Belum ada akses tercatat.</p>}
      {data && data.items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-semibold">Waktu</th>
                <th className="py-2 pr-4 font-semibold">Aktivitas</th>
                <th className="py-2 font-semibold">Klien</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 pr-4 whitespace-nowrap text-slate-600">{formatDateTime(e.createdAt)}</td>
                  <td className="py-2 pr-4">{ACCESS_ACTION_LABEL[e.action] ?? e.action}</td>
                  <td className="py-2">
                    {e.bookingId && e.clientName ? (
                      <Link href={`/psychologist/sessions/${e.bookingId}`} className="text-teal-700 hover:underline">
                        {e.clientName}
                      </Link>
                    ) : (
                      (e.clientName ?? '—')
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </section>
  );
}

export default function PsychologistSecurityPage() {
  const { lock } = useAuth();
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Privasi & keamanan</h1>
      <EmailVerificationCard />
      <TwoFactorSettings />

      <div className="grid gap-6 md:grid-cols-2">
        <section className="card space-y-2">
          <h2 className="font-semibold">Kunci otomatis</h2>
          <p className="text-sm text-slate-600">
            Portal terkunci setelah {IDLE_LOCK_MINUTES} menit tanpa aktivitas (peringatan muncul 1 menit sebelumnya) dan
            sesi masuk diakhiri di server. Menutup tab tanpa keluar pun aman: sesi psikolog berakhir sendiri setelah 30
            menit tidak aktif.
          </p>
          <button type="button" onClick={() => void lock()} className="btn-secondary">
            Kunci sekarang
          </button>
        </section>
        <section className="card space-y-2">
          <h2 className="font-semibold">Notifikasi & pengingat</h2>
          <p className="text-sm text-slate-600">
            Pengingat sesi (H-1 dan 1 jam sebelumnya), janji baru, dan perubahan jadwal dikirim lewat email ke Anda dan
            klien. Isinya hanya waktu dan tautan, tanpa nama klien, topik, atau isi konseling, karena notifikasi bisa
            terlihat di layar kunci.
          </p>
        </section>
      </div>

      <ClientDataGate>
        <AccessLog />
      </ClientDataGate>
    </div>
  );
}
