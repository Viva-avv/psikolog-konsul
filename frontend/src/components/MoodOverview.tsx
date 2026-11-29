'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { AiDisclaimer } from '@/components/AiDisclaimer';
import { CrisisPanel } from '@/components/CrisisPanel';
import { MoodChart } from '@/components/MoodChart';
import { MoodFrog } from '@/components/MoodFrog';
import { SupportCard } from '@/components/SupportCard';
import { api, ApiError } from '@/lib/api';
import { gameBySlug } from '@/lib/games';
import { MIN_INSIGHT_ENTRIES, MOODS, RANGES, WEEKDAYS, WEEK_ORDER, emotionLabel, factorLabel, moodInfo } from '@/lib/mood';
import type { MoodInsight, MoodRange, MoodSummary } from '@/lib/types';

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <div className="mt-1 text-xl font-semibold">{value}</div>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Stats({ summary }: { summary: MoodSummary }) {
  const { average, previousAverage } = summary;
  const delta = average !== null && previousAverage !== null ? Math.round((average - previousAverage) * 10) / 10 : null;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Stat
        label="Rata-rata"
        value={
          average !== null ? (
            <span className="flex items-center gap-2">
              <MoodFrog value={average} size={36} className="h-9 w-9" />
              {average}
            </span>
          ) : (
            '–'
          )
        }
        hint={
          delta === null
            ? average !== null
              ? moodInfo(average).label
              : undefined
            : delta === 0
              ? 'Sama dengan periode sebelumnya'
              : `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)} dari periode sebelumnya`
        }
      />
      <Stat label="Hari tercatat" value={`${summary.entryCount}/${summary.days}`} />
      <Stat label="Beruntun" value={`${summary.streak} hari`} hint={summary.streak ? 'Pertahankan!' : 'Mulai hari ini'} />
    </div>
  );
}

function Patterns({ summary }: { summary: MoodSummary }) {
  const maxDistribution = Math.max(1, ...summary.distribution);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Sebaran suasana hati</h3>
        <ul className="space-y-1.5">
          {[...MOODS].reverse().map((m) => {
            const count = summary.distribution[m.value - 1];
            return (
              <li key={m.value} className="flex items-center gap-2 text-sm">
                <MoodFrog value={m.value} size={28} decorative className="h-7 w-7" />
                <span className="sr-only">{m.label}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div className={`h-full rounded-full ${m.bar}`} style={{ width: `${(count / maxDistribution) * 100}%` }} />
                </div>
                <span className="w-6 text-right text-slate-600">{count}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Rata-rata per hari</h3>
        <div className="flex h-28 items-end justify-between gap-1.5">
          {WEEK_ORDER.map((d) => {
            const w = summary.weekdays[d];
            return (
              <div key={d} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-20 w-full items-end rounded bg-slate-50">
                  {w.average !== null && (
                    <div
                      className={`w-full rounded ${moodInfo(w.average).bar}`}
                      style={{ height: `${(w.average / 5) * 100}%` }}
                      title={`${WEEKDAYS[d]}: rata-rata ${w.average} dari ${w.count} catatan`}
                    />
                  )}
                </div>
                <span className="text-xs text-slate-500">{WEEKDAYS[d]}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Emosi yang sering muncul</h3>
        {summary.emotions.length ? (
          <div className="flex flex-wrap gap-2">
            {summary.emotions.slice(0, 8).map((e) => (
              <span key={e.key} className="rounded-full bg-slate-100 px-3 py-1 text-xs">
                {emotionLabel(e.key)} <strong>{e.count}×</strong>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Belum ada emosi yang dicatat.</p>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Faktor & rata-rata suasana hati</h3>
        {summary.factors.length ? (
          <ul className="space-y-1 text-sm">
            {summary.factors.slice(0, 6).map((f) => (
              <li key={f.key} className="flex items-center justify-between gap-2">
                <span>
                  {factorLabel(f.key)} <span className="text-slate-500">· {f.count}×</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <MoodFrog value={f.average} size={24} className="h-6 w-6" />
                  {f.average}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Belum ada faktor yang dicatat.</p>
        )}
      </div>
    </div>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** Before/after mood change from the relaxation games ("Ruang Main Katak"). */
function RelaxEffect({ relax }: { relax: MoodSummary['relax'] }) {
  return (
    <div className="space-y-3 rounded-xl bg-mint/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Efek game relaksasi</h3>
        <Link href="/games" className="text-sm font-semibold text-teal-700 hover:underline">
          {relax.sessions ? 'Main lagi →' : 'Coba sekarang →'}
        </Link>
      </div>
      {relax.rated === 0 || relax.averageBefore === null || relax.averageAfter === null ? (
        <p className="text-sm text-slate-600">
          {relax.sessions
            ? `${relax.sessions} sesi dimainkan, tetapi suasana hati sebelum dan sesudahnya belum diisi.`
            : 'Belum ada sesi game pada rentang ini. Coba game singkat 1–3 menit, lalu lihat perubahan suasana hatimu di sini.'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className="flex items-center gap-1.5">
              Sebelum <MoodFrog value={relax.averageBefore} size={32} className="h-8 w-8" /> <strong>{relax.averageBefore}</strong>
            </span>
            <span aria-hidden className="text-slate-500">
              →
            </span>
            <span className="flex items-center gap-1.5">
              Sesudah <MoodFrog value={relax.averageAfter} size={32} className="h-8 w-8" /> <strong>{relax.averageAfter}</strong>
            </span>
            {relax.averageChange !== null && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${relax.averageChange > 0 ? 'bg-sage text-teal-900' : 'bg-white text-slate-700'}`}
              >
                {signed(relax.averageChange)} rata-rata
              </span>
            )}
          </div>
          <p className="text-sm text-slate-700">
            {relax.improved} dari {relax.rated} sesi terasa lebih baik setelah bermain.
          </p>
          <ul className="flex flex-wrap gap-2 text-xs">
            {relax.games.map((g) => (
              <li key={g.game} className="rounded-full bg-white/80 px-3 py-1 text-slate-700">
                {gameBySlug(g.game)?.title ?? g.game} · {g.rated} sesi
                {g.averageChange !== null && <strong> · {signed(g.averageChange)}</strong>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Insight({ summary, aiConsented, ensureAi }: { summary: MoodSummary; aiConsented: boolean; ensureAi: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<MoodInsight | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enough = summary.entryCount >= MIN_INSIGHT_ENTRIES;

  async function request() {
    setBusy(true);
    setError(null);
    try {
      await ensureAi();
      setResult(await api<MoodInsight>('/mood/insight', { method: 'POST', body: { days: summary.days } }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal meminta ringkasan AI');
    } finally {
      setBusy(false);
    }
  }

  if (result?.type === 'CRISIS') return <CrisisPanel crisis={result.crisis} />;
  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-4">
      <h3 className="font-semibold">Ringkasan pola dari AI</h3>
      {result?.type === 'INSIGHT' ? (
        <>
          <div className="space-y-2 text-sm leading-relaxed text-slate-800">
            {result.text.split(/\n{2,}/).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <AiDisclaimer />
        </>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            AI membaca statistik di atas (bukan isi jurnalmu) lalu menjelaskan pola yang terlihat beserta langkah kecil
            yang bisa dicoba.
            {!aiConsented && ' Dengan menekan tombol ini, kamu menyetujui statistik suasana hatimu diproses oleh model AI di server platform.'}
          </p>
          <button onClick={request} disabled={busy || !enough} className="btn-primary">
            {busy ? 'AI sedang menyusun ringkasan (bisa 1–2 menit)...' : 'Minta ringkasan AI'}
          </button>
          {!enough && (
            <p className="text-xs text-slate-500">
              Catat suasana hatimu minimal {MIN_INSIGHT_ENTRIES} hari pada rentang ini untuk membuka ringkasan AI.
            </p>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </>
      )}
    </div>
  );
}

interface Props {
  summary: MoodSummary | null;
  days: MoodRange;
  onDaysChange: (days: MoodRange) => void;
  aiConsented: boolean;
  ensureAi: () => Promise<void>;
}

export function MoodOverview({ summary, days, onDaysChange, aiConsented, ensureAi }: Props) {
  return (
    <section className="card space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Dashboard suasana hati</h2>
        <div role="group" aria-label="Rentang waktu" className="flex rounded-full border border-slate-200 bg-white p-1 text-sm">
          {RANGES.map((r) => (
            <button
              key={r}
              aria-pressed={days === r}
              onClick={() => onDaysChange(r)}
              className={`rounded-full px-3 py-1 transition ${days === r ? 'bg-sage font-bold text-slate-900' : 'text-slate-600 hover:bg-mint'}`}
            >
              {r} hari
            </button>
          ))}
        </div>
      </div>

      {!summary || summary.days !== days ? (
        <p className="text-sm text-slate-500">Memuat...</p>
      ) : (
        <>
          <Stats summary={summary} />
          <MoodChart series={summary.series} average={summary.average} />
          {summary.support && <SupportCard />}
          {summary.entryCount > 0 && <Patterns summary={summary} />}
          <RelaxEffect relax={summary.relax} />
          <Insight summary={summary} aiConsented={aiConsented} ensureAi={ensureAi} />
        </>
      )}
    </section>
  );
}
