'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { MoodFrog } from '@/components/MoodFrog';
import { SupportCard } from '@/components/SupportCard';
import { api } from '@/lib/api';
import { useGameSound } from '@/lib/game-sound';
import { SESSION_HINT_SEC, SESSION_MAX_SEC, type GameInfo, type GameOverview } from '@/lib/games';
import { moodInfo } from '@/lib/mood';
import { useConsents } from '@/lib/use-consents';
import { MoodCheck } from './MoodCheck';
import { RelaxDisclaimer } from './RelaxDisclaimer';
import type { GameContext } from './types';

type Phase = 'before' | 'play' | 'after' | 'result';
type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'too-short';

// Mirrors the backend minimum (games.schema.ts).
const MIN_RECORDED_SEC = 5;

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

function changeMessage(before: number | null, after: number | null) {
  if (before === null || after === null) return 'Terima kasih sudah meluangkan waktu untuk dirimu sendiri.';
  const diff = after - before;
  if (diff > 0) return `Suasana hatimu naik ${diff} tingkat. Senang sekali melihatnya!`;
  if (diff === 0) return 'Suasana hatimu stabil. Meluangkan waktu untuk diri sendiri tetap berarti.';
  return 'Tidak apa-apa jika perasaanmu belum membaik. Bercerita kepada seseorang bisa membantu.';
}

export function GameShell({ game, children }: { game: GameInfo; children: (ctx: GameContext) => ReactNode }) {
  const { has, grant } = useConsents();
  const sound = useGameSound();
  const { setAmbient, unlock } = sound;
  const [phase, setPhase] = useState<Phase>('before');
  const [before, setBefore] = useState<number | null>(null);
  const [after, setAfter] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [round, setRound] = useState(0);
  const [overview, setOverview] = useState<GameOverview | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [seedsEarned, setSeedsEarned] = useState(0);
  const startedAt = useRef(0);
  const duration = useRef(0);

  const loadOverview = useCallback(() => {
    api<GameOverview>('/games/overview')
      .then(setOverview)
      .catch(() => setOverview(null));
  }, []);

  useEffect(loadOverview, [loadOverview]);

  useEffect(() => {
    setAmbient(phase === 'play');
  }, [phase, setAmbient]);

  useEffect(() => {
    if (phase !== 'play') return;
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  function start(mood: number | null) {
    unlock();
    setBefore(mood);
    startedAt.current = Date.now();
    setElapsed(0);
    setPhase('play');
    window.scrollTo({ top: 0 });
  }

  function finish() {
    duration.current = Math.round((Date.now() - startedAt.current) / 1000);
    setPhase('after');
    window.scrollTo({ top: 0 });
  }

  async function save(moodAfter: number | null) {
    setSaveState('saving');
    try {
      const r = await api<{ seedsEarned: number }>('/games/sessions', {
        method: 'POST',
        body: { game: game.slug, moodBefore: before, moodAfter, durationSec: Math.min(duration.current, 3600) },
      });
      setSeedsEarned(r.seedsEarned);
      setSaveState('saved');
      loadOverview();
    } catch {
      setSaveState('error');
    }
  }

  function complete(mood: number | null) {
    setAfter(mood);
    setPhase('result');
    if (duration.current < MIN_RECORDED_SEC) setSaveState('too-short');
    else if (has('STORE_JOURNAL')) void save(mood);
    else setSaveState('idle');
  }

  function playAgain() {
    setRound((r) => r + 1);
    setBefore(null);
    setAfter(null);
    setSaveState('idle');
    setSeedsEarned(0);
    setPhase('before');
  }

  const overTime = elapsed >= SESSION_MAX_SEC;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link href="/games" className="text-sm font-semibold text-teal-700 hover:underline">
            ← Semua game
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">{game.title}</h1>
          <p className="text-sm text-slate-600">{game.benefit}</p>
        </div>
      </div>

      {phase === 'before' && (
        <>
          <MoodCheck
            title="Bagaimana perasaanmu sebelum bermain?"
            subtitle="Pilih yang paling mendekati. Satu sesi cukup 1–3 menit."
            confirmLabel="Mulai bermain"
            onConfirm={start}
            onSkip={() => start(null)}
          />
          <RelaxDisclaimer />
        </>
      )}

      {phase === 'play' && (
        <>
          <div className="sticky top-2 z-30 flex flex-wrap items-center justify-between gap-2 rounded-full border border-slate-200 bg-white/95 py-2 pr-2 pl-4 shadow-sm">
            <p className="text-sm text-slate-600">
              <span className="font-bold text-slate-900 tabular-nums">{clock(elapsed)}</span>
              <span className="hidden sm:inline"> · sesi singkat 1–3 menit</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={sound.toggle}
                aria-pressed={sound.enabled}
                aria-label={sound.enabled ? 'Matikan suara alam' : 'Nyalakan suara alam'}
                className="rounded-full border border-slate-200 px-3 py-2 text-sm transition hover:bg-mint"
              >
                <span aria-hidden>{sound.enabled ? '🔊' : '🔇'}</span>
                <span className="ml-1 hidden sm:inline">{sound.enabled ? 'Suara on' : 'Suara off'}</span>
              </button>
              <button
                type="button"
                onClick={finish}
                className={`btn-primary ${overTime ? 'ring-4 ring-teal-300 motion-safe:animate-pulse' : ''}`}
              >
                Selesai
              </button>
            </div>
          </div>
          {elapsed >= SESSION_HINT_SEC && (
            <p role="status" className="rounded-2xl bg-mint px-4 py-2 text-center text-sm text-slate-700">
              {overTime
                ? 'Sudah 3 menit 🌿 Sesi ini sudah cukup. Tekan "Selesai" saat kamu siap.'
                : 'Kamu bisa menekan "Selesai" kapan saja.'}
            </p>
          )}
          <div key={round}>{children({ play: sound.play, overview })}</div>
        </>
      )}

      {phase === 'after' && (
        <MoodCheck
          title="Bagaimana perasaanmu sekarang?"
          subtitle="Bandingkan dengan sebelum bermain. Tidak ada jawaban yang salah."
          confirmLabel="Lihat hasil"
          onConfirm={complete}
          onSkip={() => complete(null)}
        />
      )}

      {phase === 'result' && (
        <section className="card mx-auto max-w-xl space-y-5 text-center">
          <h2 className="text-xl font-extrabold text-slate-900">Sesi selesai 🐸</h2>
          {before !== null && after !== null && (
            <div className="flex items-center justify-center gap-4">
              <figure className="flex flex-col items-center gap-1">
                <MoodFrog value={before} size={72} decorative className="h-16 w-16" />
                <figcaption className="text-xs text-slate-600">Sebelum: {moodInfo(before).label}</figcaption>
              </figure>
              <span aria-hidden className="text-2xl text-slate-500">
                →
              </span>
              <figure className="flex flex-col items-center gap-1">
                <MoodFrog value={after} size={72} decorative className="h-16 w-16 motion-safe:animate-pop-in" />
                <figcaption className="text-xs text-slate-600">Sesudah: {moodInfo(after).label}</figcaption>
              </figure>
            </div>
          )}
          <p className="text-slate-700">{changeMessage(before, after)}</p>

          <SaveStatus state={saveState} consented={has('STORE_JOURNAL')} seedsEarned={seedsEarned} onSave={async () => {
            try {
              await grant('STORE_JOURNAL');
            } catch {
              setSaveState('error');
              return;
            }
            await save(after);
          }} />

          {(after === 1 || overview?.support) && (
            <div className="text-left">
              <SupportCard title={after === 1 ? 'Perasaanmu masih terasa sangat berat.' : undefined} />
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" className="btn-primary" onClick={playAgain}>
              Main lagi
            </button>
            <Link href="/games" className="btn-secondary">
              Pilih game lain
            </Link>
            <Link href="/mood" className="btn-secondary">
              Dashboard suasana hati
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

function SaveStatus({
  state,
  consented,
  seedsEarned,
  onSave,
}: {
  state: SaveState;
  consented: boolean;
  seedsEarned: number;
  onSave: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  if (state === 'saved') {
    return (
      <p className="text-sm text-teal-700">
        Tersimpan di dashboard suasana hati (terenkripsi).
        {seedsEarned > 0 && (
          <>
            {' '}
            Kamu mendapat {seedsEarned} biji teratai untuk{' '}
            <Link href="/games/dandani-kodo" className="font-semibold underline">
              Dandani Kodo
            </Link>{' '}
            🌱
          </>
        )}
      </p>
    );
  }
  if (state === 'saving') return <p className="text-sm text-slate-500">Menyimpan...</p>;
  if (state === 'too-short') return <p className="text-sm text-slate-500">Sesi terlalu singkat untuk dicatat.</p>;
  if (state === 'error') return <p className="text-sm text-red-600">Gagal menyimpan hasil sesi. Coba lagi nanti.</p>;
  if (consented) return null;
  return (
    <div className="rounded-2xl bg-mint/70 p-4 text-left text-sm text-slate-700">
      <p>
        Ingin melihat perubahan suasana hatimu dari waktu ke waktu? Hasil sesi akan disimpan terenkripsi bersama jurnal
        suasana hatimu, dan bisa dihapus kapan saja di halaman Privasi.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onSave().finally(() => setBusy(false));
        }}
        className="btn-primary mt-3"
      >
        {busy ? 'Menyimpan...' : 'Simpan ke dashboard suasana hati'}
      </button>
    </div>
  );
}
