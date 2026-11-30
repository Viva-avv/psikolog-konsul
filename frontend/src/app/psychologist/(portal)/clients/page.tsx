'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ClientDataGate } from '@/components/psychologist/ClientDataGate';
import { api, ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { ClientSummaryRow } from '@/lib/types';

function ClientList() {
  const [clients, setClients] = useState<ClientSummaryRow[] | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ items: ClientSummaryRow[] }>('/psychologists/me/clients')
      .then((r) => setClients(r.items))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Gagal memuat klien'));
  }, []);

  const shown = useMemo(
    () => clients?.filter((c) => c.fullName.toLowerCase().includes(query.trim().toLowerCase())) ?? [],
    [clients, query],
  );

  if (!clients) return <p className="text-sm text-slate-500">{error ?? 'Memuat...'}</p>;

  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Klien saya</h1>
          <p className="text-sm text-slate-600">Hanya klien yang pernah atau akan sesi dengan Anda.</p>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama klien"
          aria-label="Cari nama klien"
          className="input max-w-xs"
        />
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-slate-500">{clients.length ? 'Tidak ada yang cocok.' : 'Belum ada klien.'}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((c) => (
            <li key={c.id}>
              <Link href={`/psychologist/clients/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-2 py-3 hover:bg-mint/60">
                <div>
                  <p className="font-semibold text-slate-900">{c.fullName}</p>
                  <p className="text-sm text-slate-500">
                    {c.sessions} sesi
                    {c.lastSessionAt && ` · terakhir ${formatDateTime(c.lastSessionAt)}`}
                    {c.nextSessionAt && ` · berikutnya ${formatDateTime(c.nextSessionAt)}`}
                  </p>
                </div>
                <span className="flex flex-wrap gap-1 text-xs">
                  <span className={`rounded-full px-2 py-0.5 ${c.serviceConsent ? 'bg-teal-100 text-teal-900' : 'bg-butter text-amber-900'}`}>
                    {c.serviceConsent ? 'Persetujuan layanan ✓' : 'Persetujuan layanan belum ada'}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 ${c.hasGoals ? 'bg-sky text-slate-800' : 'bg-slate-100 text-slate-600'}`}>
                    {c.hasGoals ? 'Tujuan tercatat' : 'Tujuan belum dicatat'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500">Membuka daftar dan profil klien tercatat di riwayat akses Anda.</p>
    </section>
  );
}

export default function ClientsPage() {
  return (
    <ClientDataGate>
      <ClientList />
    </ClientDataGate>
  );
}
