'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Kodo } from '@/components/Kodo';
import { FROG_PALETTE } from '@/lib/games';
import type { GameContext } from './types';

const DURATION = { inhale: 4000, hold: 4000, exhale: 6000 } as const;
const MAX_SCALE = 1.35;
const SETTLE_MS = 1200;
const MAX_BUBBLES = 18;
const BUBBLE_COLORS = ['#c0dcef', '#d3caf0', '#f9cbc6', '#f9e5a6', '#c6eddb', '#e8ccf1', '#f9d3b2'];
// Circumference of the progress ring (r = 46 in a 100x100 box).
const RING = 2 * Math.PI * 46;

type Phase = 'ready' | keyof typeof DURATION;

const TEXT: Record<Phase, { title: string; manual: string; auto: string }> = {
  ready: {
    title: 'Siap?',
    manual: 'Tekan dan tahan layar untuk mulai menarik napas.',
    auto: 'Ikuti katak, napas berikutnya segera dimulai.',
  },
  inhale: {
    title: 'Tarik napas',
    manual: 'Tahan layar sambil menghirup perlahan lewat hidung.',
    auto: 'Hirup perlahan lewat hidung.',
  },
  hold: { title: 'Tahan', manual: 'Tetap tahan layar, napas ditahan sebentar.', auto: 'Tahan napas sebentar.' },
  exhale: {
    title: 'Embuskan',
    manual: 'Lepaskan layar, embuskan perlahan lewat mulut.',
    auto: 'Embuskan perlahan lewat mulut.',
  },
};

const ease = (p: number) => -(Math.cos(Math.PI * p) - 1) / 2;

interface Bubble {
  id: number;
  x: number;
  y: number;
  size: number;
  color: string;
  delay: number;
}

/**
 * 4-4-6 breathing: the frog inflates while the user holds the screen (inhale + hold) and deflates after
 * release (exhale). Each finished cycle adds a pastel bubble to the pond. Auto mode needs no holding.
 */
export function BreathingGame({ play }: GameContext) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [auto, setAuto] = useState(false);
  const [cycles, setCycles] = useState(0);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const frogRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  // Mutable animation state read by the rAF loop; React state only mirrors what the UI shows.
  const s = useRef({ phase: 'ready' as Phase, start: 0, from: 1, scale: 1, pressing: false, auto: false, seconds: null as number | null, bubbleId: 0 });

  const enter = useCallback(
    (next: Phase, from?: number) => {
      const st = s.current;
      st.phase = next;
      st.start = performance.now();
      if (from !== undefined) st.from = from;
      setPhase(next);
      if (next === 'inhale') play('chime-in');
      if (next === 'exhale') play('chime-out');
    },
    [play],
  );

  const completeCycle = useCallback(() => {
    const st = s.current;
    const id = ++st.bubbleId;
    setCycles((c) => c + 1);
    setBubbles((list) => [
      ...list.slice(-(MAX_BUBBLES - 1)),
      {
        id,
        x: 6 + Math.random() * 88,
        y: 10 + Math.random() * 45,
        size: 18 + Math.random() * 22,
        color: BUBBLE_COLORS[id % BUBBLE_COLORS.length],
        delay: Math.random() * 2,
      },
    ]);
    play('plop');
    if (st.auto) {
      enter('inhale');
    } else {
      enter('ready', 1);
      setHint('Bagus sekali. Tekan dan tahan lagi saat siap untuk napas berikutnya.');
    }
  }, [enter, play]);

  useEffect(() => {
    let raf = 0;
    const tick = (now: number) => {
      const st = s.current;
      const elapsed = now - st.start;
      let progress = 0;
      if (st.phase === 'ready') {
        st.scale = st.from + (1 - st.from) * ease(Math.min(1, elapsed / SETTLE_MS));
      } else {
        progress = Math.min(1, elapsed / DURATION[st.phase]);
        if (st.phase === 'inhale') st.scale = 1 + (MAX_SCALE - 1) * ease(progress);
        else if (st.phase === 'hold') st.scale = MAX_SCALE;
        else st.scale = MAX_SCALE - (MAX_SCALE - 1) * ease(progress);
      }
      if (frogRef.current) frogRef.current.style.transform = `scale(${st.scale})`;
      if (ringRef.current) ringRef.current.style.strokeDashoffset = String(RING * (1 - progress));

      const left = st.phase === 'ready' ? null : Math.max(1, Math.ceil((DURATION[st.phase] - elapsed) / 1000));
      if (left !== st.seconds) {
        st.seconds = left;
        setSeconds(left);
      }

      if (progress >= 1) {
        if (st.phase === 'inhale') enter('hold');
        else if (st.phase === 'hold') enter('exhale');
        else if (st.phase === 'exhale') completeCycle();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [enter, completeCycle]);

  const press = useCallback(() => {
    const st = s.current;
    if (st.pressing) return;
    st.pressing = true;
    if (!st.auto && st.phase === 'ready') {
      setHint(null);
      enter('inhale');
    }
  }, [enter]);

  const release = useCallback(() => {
    const st = s.current;
    if (!st.pressing) return;
    st.pressing = false;
    if (st.auto) return;
    if (st.phase === 'inhale') {
      enter('ready', st.scale);
      setHint('Tidak apa-apa. Tekan dan tahan lagi saat kamu siap.');
    } else if (st.phase === 'hold') {
      enter('exhale');
    }
  }, [enter]);

  useEffect(() => {
    window.addEventListener('blur', release);
    return () => window.removeEventListener('blur', release);
  }, [release]);

  function toggleAuto() {
    const next = !auto;
    setAuto(next);
    s.current.auto = next;
    if (next && s.current.phase === 'ready') {
      setHint(null);
      enter('inhale');
    }
  }

  const calm = phase === 'hold' || phase === 'exhale';

  return (
    <div className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        aria-label="Area napas. Tekan dan tahan untuk menarik napas, lepaskan untuk mengembuskan. Spasi juga bisa dipakai."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          press();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            press();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            release();
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="relative flex min-h-[440px] cursor-pointer touch-none flex-col items-center overflow-hidden rounded-[28px] bg-linear-to-b from-sky via-mint to-sage px-4 pt-6 pb-28 select-none sm:min-h-[480px]"
      >
        <p aria-live="polite" className="text-2xl font-extrabold text-slate-900">
          {TEXT[phase].title}
        </p>
        <p aria-hidden className="h-8 text-xl font-bold text-teal-800 tabular-nums">
          {seconds ?? ''}
        </p>
        <div className="relative mt-1 grid h-60 w-60 place-items-center sm:h-64 sm:w-64">
          <svg viewBox="0 0 100 100" aria-hidden className="absolute inset-0 -rotate-90">
            <circle cx="50" cy="50" r="46" fill="none" stroke="white" strokeOpacity="0.6" strokeWidth="3" />
            <circle
              ref={ringRef}
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="#5f9554"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING}
            />
          </svg>
          <div ref={frogRef} className="w-32 will-change-transform sm:w-36">
            <Kodo colors={FROG_PALETTE.biru} eyes={calm ? 'closed' : 'open'} />
          </div>
        </div>
        <p className="mt-2 max-w-sm text-center text-sm font-semibold text-slate-700">
          {hint ?? (auto ? TEXT[phase].auto : TEXT[phase].manual)}
        </p>

        <div aria-hidden className="absolute inset-x-0 bottom-0 h-24 bg-teal-200/40">
          {bubbles.map((b) => (
            <span
              key={b.id}
              className="absolute motion-safe:animate-pop-in"
              style={{ left: `${b.x}%`, bottom: `${b.y}%` }}
            >
              <span
                className="block rounded-full border-2 border-white/80 shadow-xs motion-safe:animate-drift"
                style={{ width: b.size, height: b.size, background: b.color, animationDelay: `${b.delay}s` }}
              />
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-slate-700">
          Siklus selesai: <strong>{cycles}</strong> <span aria-hidden>🫧</span>
        </p>
        <label className="flex cursor-pointer items-center gap-2 text-slate-700">
          <input type="checkbox" checked={auto} onChange={toggleAuto} className="h-4 w-4 accent-teal-600" />
          Mode otomatis (tanpa menahan layar)
        </label>
      </div>
      <p className="text-xs text-slate-500">
        Ritme 4-4-6: tarik napas 4 detik, tahan 4 detik, embuskan 6 detik. Jika terasa pusing atau tidak nyaman, kembali
        bernapas seperti biasa dan istirahat sejenak.
      </p>
    </div>
  );
}
