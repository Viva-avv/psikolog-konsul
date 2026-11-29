'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Kodo } from '@/components/Kodo';
import { FROG_PALETTE, POND_FROGS, isUnlocked, type GameProgress, type PondFrog } from '@/lib/games';
import type { GameContext } from './types';

type Tool = 'feed' | 'pet' | 'water';

const TOOLS: Array<{ key: Tool; label: string; icon: string; help: string }> = [
  { key: 'feed', label: 'Beri makan', icon: '🍃', help: 'Ketuk katak untuk memberinya camilan.' },
  { key: 'pet', label: 'Elus', icon: '🤍', help: 'Ketuk katak untuk mengelusnya pelan-pelan.' },
  { key: 'water', label: 'Siram teratai', icon: '💧', help: 'Ketuk bunga teratai untuk menyiramnya.' },
];

// Percent positions inside the pond, in arrival order (front-centre first).
const FROG_SLOTS = [
  { x: 48, y: 80 },
  { x: 36, y: 50 },
  { x: 60, y: 50 },
  { x: 24, y: 80 },
  { x: 72, y: 80 },
  { x: 12, y: 50 },
  { x: 84, y: 50 },
  { x: 90, y: 80 },
];
const LOTUS_SLOTS = [
  { x: 12, y: 20 },
  { x: 50, y: 17 },
  { x: 88, y: 20 },
];
const MAX_BLOOM = 3;
const FIRST_ARRIVAL_MS = 4000;
const NEXT_ARRIVAL_MS = 9000;

interface Effect {
  id: number;
  x: number;
  y: number;
  text: string;
}

function Lotus({ stage }: { stage: number }) {
  const open = stage / MAX_BLOOM;
  return (
    <svg viewBox="0 0 60 50" aria-hidden className="w-full overflow-visible">
      <ellipse cx="30" cy="41" rx="27" ry="8" fill="#9fd18d" stroke="#33443a" strokeWidth="1.6" />
      <g transform="translate(30 37)">
        {[-64, -32, 0, 32, 64].map((a) => (
          <ellipse
            key={a}
            cx="0"
            cy="-10"
            rx={3.5 + 3 * open}
            ry={10 + 3 * open}
            fill={stage === 0 ? '#bfe3b0' : '#f8bfd0'}
            stroke="#33443a"
            strokeWidth="1.4"
            transform={`rotate(${a * (0.2 + 0.8 * open)})`}
            className="transition-all duration-700"
          />
        ))}
        {stage === MAX_BLOOM && <circle cx="0" cy="-5" r="4" fill="#f9e5a6" stroke="#33443a" strokeWidth="1.2" />}
      </g>
    </svg>
  );
}

function LilyPad() {
  return (
    <svg viewBox="0 0 100 34" aria-hidden className="absolute -bottom-[18%] left-1/2 w-[120%] -translate-x-1/2">
      <path d="M50 17 L96 12 A47 15 0 1 0 90 26 Z" fill="#9fd18d" stroke="#33443a" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Tap frogs to feed or pet them, water the lotuses; unlocked frogs hop in one by one. */
export function PondGame({ play, overview }: GameContext) {
  const progress = overview?.progress ?? null;
  const unlocked = POND_FROGS.filter((f) => isUnlocked(f, progress));
  const [arrived, setArrived] = useState(1);
  const [tool, setTool] = useState<Tool>('feed');
  const [lotus, setLotus] = useState([0, 0, 0]);
  const [effects, setEffects] = useState<Effect[]>([]);
  const [reactions, setReactions] = useState<Record<string, { kind: Tool; n: number }>>({});
  const [kindness, setKindness] = useState(0);
  const effectId = useRef(0);

  useEffect(() => {
    if (arrived >= unlocked.length) return;
    const id = window.setTimeout(
      () => {
        setArrived((a) => a + 1);
        play('plop');
      },
      arrived === 1 ? FIRST_ARRIVAL_MS : NEXT_ARRIVAL_MS,
    );
    return () => window.clearTimeout(id);
  }, [arrived, unlocked.length, play]);

  function showEffect(x: number, y: number, text: string) {
    const id = ++effectId.current;
    setEffects((list) => [...list, { id, x, y, text }]);
    window.setTimeout(() => setEffects((list) => list.filter((e) => e.id !== id)), 1300);
  }

  function tapFrog(frog: PondFrog, slot: { x: number; y: number }) {
    setReactions((r) => ({ ...r, [frog.key]: { kind: tool, n: (r[frog.key]?.n ?? 0) + 1 } }));
    setKindness((k) => k + 1);
    if (tool === 'feed') {
      play('plop');
      showEffect(slot.x, slot.y - 12, 'nyam! 💚');
    } else if (tool === 'pet') {
      play('sparkle');
      showEffect(slot.x, slot.y - 12, '💗');
    } else {
      play('splash');
      showEffect(slot.x, slot.y - 12, 'segar! 💧');
    }
  }

  function tapLotus(i: number) {
    const slot = LOTUS_SLOTS[i];
    if (tool !== 'water') {
      showEffect(slot.x, slot.y, 'pakai alat siram 💧');
      return;
    }
    if (lotus[i] >= MAX_BLOOM) {
      showEffect(slot.x, slot.y, 'sudah mekar 🌸');
      return;
    }
    const next = lotus[i] + 1;
    setLotus((l) => l.map((v, j) => (j === i ? next : v)));
    setKindness((k) => k + 1);
    play(next === MAX_BLOOM ? 'sparkle' : 'splash');
    showEffect(slot.x, slot.y, next === MAX_BLOOM ? 'mekar! 🌸' : '💧');
  }

  const present = unlocked.slice(0, arrived);
  const activeTool = TOOLS.find((t) => t.key === tool)!;

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Pilih alat" className="flex flex-wrap gap-2">
        {TOOLS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tool === t.key}
            onClick={() => setTool(t.key)}
            className={`rounded-full border px-4 py-2 text-sm transition ${
              tool === t.key ? 'border-teal-300 bg-sage font-bold text-slate-900' : 'border-slate-200 bg-white hover:bg-mint'
            }`}
          >
            <span aria-hidden>{t.icon}</span> {t.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-slate-600">{activeTool.help}</p>

      <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] border border-white/70 bg-linear-to-b from-sky via-[#cfe8e4] to-[#b9dccb] shadow-sm">
        <span aria-hidden className="absolute top-[62%] left-[30%] h-24 w-24 rounded-full border-2 border-white/70 motion-safe:animate-ripple" />
        <span
          aria-hidden
          className="absolute top-[35%] left-[75%] h-20 w-20 rounded-full border-2 border-white/70 motion-safe:animate-ripple"
          style={{ animationDelay: '1.8s' }}
        />

        {LOTUS_SLOTS.map((slot, i) => (
          <button
            key={i}
            type="button"
            onClick={() => tapLotus(i)}
            aria-label={`Bunga teratai ${i + 1}, ${lotus[i] >= MAX_BLOOM ? 'sudah mekar' : `tahap tumbuh ${lotus[i] + 1} dari ${MAX_BLOOM + 1}`}`}
            className="absolute w-[14%] -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-105"
            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
          >
            <Lotus stage={lotus[i]} />
          </button>
        ))}

        {FROG_SLOTS.map((slot, i) => {
          const frog = present[i];
          return (
            <div
              key={i}
              className="absolute w-[15%] -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
            >
              <LilyPad />
              {frog && (
                <button
                  type="button"
                  onClick={() => tapFrog(frog, slot)}
                  aria-label={`Katak ${frog.name}`}
                  className="relative block w-full motion-safe:animate-hop-in"
                >
                  <span
                    key={reactions[frog.key]?.n ?? 0}
                    className={`block ${reactions[frog.key] ? (reactions[frog.key].kind === 'feed' ? 'motion-safe:animate-pop-in' : 'motion-safe:animate-wiggle') : ''}`}
                  >
                    <Kodo
                      colors={FROG_PALETTE[frog.color]}
                      eyes={reactions[frog.key]?.kind === 'pet' ? 'closed' : 'open'}
                    />
                  </span>
                </button>
              )}
            </div>
          );
        })}

        {effects.map((e) => (
          <span
            key={e.id}
            aria-hidden
            className="pointer-events-none absolute rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold whitespace-nowrap text-slate-800 shadow-xs motion-safe:animate-float-up motion-reduce:-translate-x-1/2"
            style={{ left: `${e.x}%`, top: `${e.y}%` }}
          >
            {e.text}
          </span>
        ))}
      </div>

      <p role="status" className="text-sm text-slate-700">
        {kindness === 0
          ? 'Kolam menunggu sentuhan lembutmu.'
          : kindness < 10
            ? `Kebaikan kecil hari ini: ${kindness} 💚`
            : `Kebaikan kecil hari ini: ${kindness} 💚 Kolam terasa hangat berkat kamu.`}
        {present.length < unlocked.length && ' Ada katak lain yang sedang dalam perjalanan ke kolam...'}
      </p>

      <Collection progress={progress} arrivedKeys={new Set(present.map((f) => f.key))} />
    </div>
  );
}

function Collection({ progress, arrivedKeys }: { progress: GameProgress | null; arrivedKeys: Set<string> }) {
  const unlockedCount = POND_FROGS.filter((f) => isUnlocked(f, progress)).length;
  return (
    <section className="rounded-[28px] border border-slate-100 bg-white/80 p-5">
      <h2 className="font-extrabold text-slate-900">
        Koleksi katak ({unlockedCount}/{POND_FROGS.length})
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Katak baru datang dari kebiasaan sehatmu: mencatat suasana hati, menulis jurnal, dan bersyukur. Tidak ada yang
        hilang kalau kamu melewatkan satu hari.{' '}
        <Link href="/mood" className="font-semibold text-teal-700 hover:underline">
          Ke Pantau Suasana Hati →
        </Link>
      </p>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {POND_FROGS.map((f) => {
          const open = isUnlocked(f, progress);
          const current = f.requires ? Math.min(progress?.[f.requires.habit] ?? 0, f.requires.target) : 0;
          return (
            <li key={f.key} className={`rounded-2xl p-3 text-center ${open ? 'bg-mint/70' : 'bg-slate-50'}`}>
              <Kodo
                className={`mx-auto h-14 w-16 ${open ? '' : 'opacity-60'}`}
                colors={open ? FROG_PALETTE[f.color] : { body: '#e6ebe2', shade: '#cfd8ca' }}
                faceless={!open}
              />
              <p className="mt-1 text-sm font-bold text-slate-900">{open ? f.name : '???'}</p>
              <p className="text-xs text-slate-600">
                {open ? (arrivedKeys.has(f.key) ? 'Ada di kolam' : 'Sedang menuju kolam') : f.hint}
              </p>
              {!open && f.requires && (
                <p className="mt-1 text-xs font-semibold text-teal-800">
                  {current}/{f.requires.target}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
