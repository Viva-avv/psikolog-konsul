'use client';

import { useState } from 'react';
import { CrisisPanel } from '@/components/CrisisPanel';
import { MoodFrog } from '@/components/MoodFrog';
import { api, ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { MAX_BACKFILL_DAYS, addDays, emotionLabel, factorLabel, moodInfo, todayLocal } from '@/lib/mood';
import type { CrisisInfo, JournalReflection, MoodEntry } from '@/lib/types';

interface EntryActions {
  aiConsented: boolean;
  ensureAi: () => Promise<void>;
  onEdit: (date: string) => void;
  onUpdated: (entry: MoodEntry) => void;
  onDeleted: () => void;
}

function EntryCard({ entry, aiConsented, ensureAi, onEdit, onUpdated, onDeleted }: EntryActions & { entry: MoodEntry }) {
  const [busy, setBusy] = useState<'reflect' | 'delete' | null>(null);
  const [crisis, setCrisis] = useState<CrisisInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mood = moodInfo(entry.mood);
  const editable = entry.date >= addDays(todayLocal(), -MAX_BACKFILL_DAYS);

  async function reflect() {
    setBusy('reflect');
    setError(null);
    try {
      await ensureAi();
      const r = await api<JournalReflection>(`/mood/entries/${entry.date}/reflection`, { method: 'POST' });
      if (r.type === 'CRISIS') setCrisis(r.crisis);
      else onUpdated(r.entry);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal meminta refleksi AI');
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirm(`Hapus catatan ${formatDate(entry.date)} secara permanen?`)) return;
    setBusy('delete');
    setError(null);
    try {
      await api(`/mood/entries/${entry.date}`, { method: 'DELETE' });
      onDeleted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus catatan');
      setBusy(null);
    }
  }

  return (
    <li className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <MoodFrog value={entry.mood} size={48} decorative className="h-12 w-12" />
          <div>
            <p className="font-medium">{formatDate(entry.date)}</p>
            <p className="text-sm text-slate-600">{mood.label}</p>
          </div>
        </div>
        <div className="flex gap-3 text-sm">
          {editable && (
            <button onClick={() => onEdit(entry.date)} className="text-teal-700 hover:underline">
              Ubah
            </button>
          )}
          <button onClick={remove} disabled={busy !== null} className="text-slate-500 hover:text-red-600">
            {busy === 'delete' ? 'Menghapus...' : 'Hapus'}
          </button>
        </div>
      </div>

      {(entry.emotions.length > 0 || entry.factors.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {entry.emotions.map((e) => (
            <span key={e} className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs text-teal-800">
              {emotionLabel(e)}
            </span>
          ))}
          {entry.factors.map((f) => (
            <span key={f} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">
              {factorLabel(f)}
            </span>
          ))}
        </div>
      )}

      {entry.note && <p className="whitespace-pre-wrap text-sm text-slate-800">{entry.note}</p>}

      {crisis ? (
        <CrisisPanel crisis={crisis} />
      ) : entry.reflection ? (
        <div className="rounded-2xl border border-teal-200 bg-mint/80 p-4">
          <p className="mb-1 text-xs font-medium text-teal-800">Refleksi Teman Cerita (AI, bukan psikolog)</p>
          <div className="space-y-2 text-sm leading-relaxed text-slate-800">
            {entry.reflection.split(/\n{2,}/).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <button onClick={reflect} disabled={busy !== null} className="mt-2 text-xs text-teal-700 hover:underline">
            {busy === 'reflect' ? 'AI sedang menulis ulang (bisa 1–2 menit)...' : 'Minta refleksi baru'}
          </button>
        </div>
      ) : (
        entry.note && (
          <div className="space-y-1">
            <button
              onClick={reflect}
              disabled={busy !== null}
              className="rounded-lg border border-teal-600 px-3 py-1.5 text-sm text-teal-800 hover:bg-teal-50 disabled:opacity-60"
            >
              {busy === 'reflect' ? 'AI sedang menulis refleksi (bisa 1–2 menit)...' : 'Minta refleksi AI'}
            </button>
            {!aiConsented && (
              <p className="text-xs text-slate-500">
                Dengan menekan tombol ini, kamu menyetujui jurnalmu diproses oleh model AI di server platform.
              </p>
            )}
          </div>
        )
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </li>
  );
}

export function JournalList({ entries, days, ...actions }: EntryActions & { entries: MoodEntry[] | null; days: number }) {
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Jurnal {days} hari terakhir</h2>
        <p className="text-sm text-slate-600">
          Minta refleksi AI untuk jurnal yang sudah kamu tulis. Refleksi disimpan terenkripsi bersama catatanmu.
        </p>
      </div>
      {!entries ? (
        <p className="text-sm text-slate-500">Memuat...</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-slate-500">Belum ada catatan pada rentang ini. Mulai dengan check-in hari ini.</p>
      ) : (
        <ul className="space-y-3">
          {entries.map((e) => (
            <EntryCard key={e.id} entry={e} {...actions} />
          ))}
        </ul>
      )}
    </section>
  );
}
