'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RequireRole } from '@/components/RequireRole';
import { JournalList } from '@/components/JournalList';
import { MoodCheckIn } from '@/components/MoodCheckIn';
import { MoodOverview } from '@/components/MoodOverview';
import { api } from '@/lib/api';
import { todayLocal } from '@/lib/mood';
import { useConsents } from '@/lib/use-consents';
import type { MoodEntry, MoodRange, MoodSummary } from '@/lib/types';

function JournalConsent({ onAccept }: { onAccept: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="card mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Pantau Suasana Hati</h1>
      <p className="text-sm text-slate-700">
        Catat suasana hati dan jurnal harianmu, lalu lihat polanya dari waktu ke waktu. AI pendamping bisa membantumu
        merefleksikan jurnal dan merangkum pola suasana hatimu.
      </p>
      <ul className="list-inside list-disc space-y-1 text-sm text-slate-700">
        <li>Catatan dan jurnal disimpan terenkripsi dan tidak dibagikan ke psikolog maupun admin.</li>
        <li>Refleksi dan ringkasan AI bersifat opsional dan hanya berjalan saat kamu memintanya.</li>
        <li>
          Jika jurnal menunjukkan risiko keselamatan, kami menampilkan kontak bantuan. Admin hanya menerima catatan
          insiden tanpa isi jurnal.
        </li>
        <li>Kamu bisa menghapus satu catatan kapan saja, atau semuanya dengan mencabut persetujuan di halaman Privasi.</li>
      </ul>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          await onAccept()
            .catch(() => setError('Gagal menyimpan persetujuan, coba lagi.'))
            .finally(() => setBusy(false));
        }}
        className="btn-primary w-full"
      >
        Saya setuju, mulai mencatat
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

function MoodJournal({ aiConsented, ensureAi }: { aiConsented: boolean; ensureAi: () => Promise<void> }) {
  const [days, setDays] = useState<MoodRange>(30);
  const [summary, setSummary] = useState<MoodSummary | null>(null);
  const [entries, setEntries] = useState<MoodEntry[] | null>(null);
  const [date, setDate] = useState(todayLocal);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const checkInRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const [s, e] = await Promise.all([
        api<MoodSummary>(`/mood/summary?days=${days}`),
        api<{ items: MoodEntry[] }>(`/mood/entries?days=${days}`),
      ]);
      setSummary(s);
      setEntries(e.items);
      setError(null);
    } catch {
      setError('Gagal memuat data suasana hati');
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pantau Suasana Hati</h1>
        <p className="mt-1 text-sm text-slate-600">
          Luangkan satu menit setiap hari untuk mencatat perasaanmu. Ini alat refleksi diri, <strong>bukan diagnosis</strong>.
        </p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div ref={checkInRef} className="scroll-mt-4">
          <MoodCheckIn date={date} onDateChange={setDate} reloadKey={reloadKey} onSaved={load} />
        </div>
        <MoodOverview summary={summary} days={days} onDaysChange={setDays} aiConsented={aiConsented} ensureAi={ensureAi} />
      </div>

      <JournalList
        entries={entries}
        days={days}
        aiConsented={aiConsented}
        ensureAi={ensureAi}
        onEdit={(d) => {
          setDate(d);
          checkInRef.current?.scrollIntoView({ behavior: 'smooth' });
        }}
        onUpdated={(entry) => setEntries((list) => list?.map((e) => (e.id === entry.id ? entry : e)) ?? null)}
        onDeleted={() => {
          setReloadKey((k) => k + 1);
          load();
        }}
      />
    </div>
  );
}

function MoodPage() {
  const { has, loading, grant } = useConsents();
  if (loading) return <p className="text-sm text-slate-500">Memuat...</p>;
  if (!has('STORE_JOURNAL')) return <JournalConsent onAccept={() => grant('STORE_JOURNAL')} />;
  return (
    <MoodJournal
      aiConsented={has('AI_PROCESSING')}
      ensureAi={async () => {
        if (!has('AI_PROCESSING')) await grant('AI_PROCESSING');
      }}
    />
  );
}

export default function Page() {
  return (
    <RequireRole roles={['USER']}>
      <MoodPage />
    </RequireRole>
  );
}
