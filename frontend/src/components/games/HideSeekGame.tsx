'use client';

import { useState } from 'react';
import { Kodo } from '@/components/Kodo';
import { ENCOURAGEMENTS, FROG_FACTS, FROG_PALETTE } from '@/lib/games';
import type { GameContext } from './types';

const LEAVES = 12;
const HIDDEN = 4;
const LEAF_SHADES = ['#9fd18d', '#b5dca0', '#8cc77c', '#a8d699'];

type ColorKey = keyof typeof FROG_PALETTE;

interface Round {
  /** Leaf index -> frog color hiding under it. */
  frogs: Map<number, ColorKey>;
  revealed: number[];
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newRound(): Round {
  const spots = shuffle(Array.from({ length: LEAVES }, (_, i) => i)).slice(0, HIDDEN);
  const colors = shuffle(Object.keys(FROG_PALETTE) as ColorKey[]).slice(0, HIDDEN);
  return { frogs: new Map(spots.map((spot, i) => [spot, colors[i]])), revealed: [] };
}

/** Draws messages without repeats until the deck runs out, then reshuffles. */
function useDeck(items: string[]) {
  const [deck, setDeck] = useState(() => shuffle(items));
  return () => {
    const [next, ...rest] = deck.length ? deck : shuffle(items);
    setDeck(rest);
    return next;
  };
}

function Leaf({ shade, tilt }: { shade: string; tilt: number }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className="h-full w-full" style={{ transform: `rotate(${tilt}deg)` }}>
      <path
        d="M50 50 L95 40 A46 46 0 1 0 88 70 Z"
        fill={shade}
        stroke="#33443a"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M50 50 L20 30 M50 50 L22 70 M50 50 L60 88" stroke="#33443a" strokeOpacity="0.25" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Frogs hide under lily leaves; each one found shares an encouragement or a fun frog fact. No timer, no fail. */
export function HideSeekGame({ play }: GameContext) {
  const [round, setRound] = useState(newRound);
  const [message, setMessage] = useState<{ text: string; color: ColorKey | null; fact: boolean } | null>(null);
  const [messages, setMessages] = useState<Map<number, { text: string; fact: boolean }>>(new Map());
  const nextEncouragement = useDeck(ENCOURAGEMENTS);
  const nextFact = useDeck(FROG_FACTS);

  const found = round.revealed.filter((i) => round.frogs.has(i)).length;
  const done = found === HIDDEN;

  function tap(i: number) {
    const color = round.frogs.get(i) ?? null;
    if (round.revealed.includes(i)) {
      const saved = messages.get(i);
      if (color && saved) setMessage({ ...saved, color });
      return;
    }
    if (done) return;
    setRound((r) => ({ ...r, revealed: [...r.revealed, i] }));
    if (!color) {
      play('splash');
      setMessage({ text: 'Hmm, tidak ada katak di sini. Coba daun yang lain 🍃', color: null, fact: false });
      return;
    }
    const fact = found % 2 === 1;
    const text = fact ? nextFact() : nextEncouragement();
    setMessages((m) => new Map(m).set(i, { text, fact }));
    setMessage({ text, color, fact });
    play(found + 1 === HIDDEN ? 'sparkle' : 'plop');
  }

  function restart() {
    setRound(newRound());
    setMessages(new Map());
    setMessage(null);
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700">
        Ada {HIDDEN} katak bersembunyi di balik daun. Ketuk daun satu per satu, pelan-pelan saja. Ditemukan:{' '}
        <strong>
          {found}/{HIDDEN}
        </strong>
      </p>

      <div className="grid grid-cols-3 gap-3 rounded-[28px] bg-linear-to-b from-sky to-[#b9dccb] p-4 sm:grid-cols-4 sm:gap-4 sm:p-6">
        {Array.from({ length: LEAVES }, (_, i) => {
          const open = round.revealed.includes(i);
          const color = round.frogs.get(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => tap(i)}
              aria-label={
                open ? (color ? `Daun ${i + 1}: katak ${FROG_PALETTE[color].name} ditemukan` : `Daun ${i + 1}: kosong`) : `Daun ${i + 1}`
              }
              className="relative aspect-square rounded-full transition-transform duration-200 hover:scale-[1.03] motion-reduce:transition-none"
            >
              {open &&
                (color ? (
                  <span className="absolute inset-[12%] motion-safe:animate-pop-in">
                    <Kodo colors={FROG_PALETTE[color]} />
                  </span>
                ) : (
                  <span aria-hidden className="absolute top-1/2 left-1/2 h-3/4 w-3/4 rounded-full border-2 border-white/80 motion-safe:animate-ripple motion-reduce:-translate-x-1/2 motion-reduce:-translate-y-1/2" />
                ))}
              <span
                className={`absolute inset-0 block transition-all duration-500 ease-out motion-reduce:transition-none ${
                  open ? 'translate-x-[38%] -translate-y-[30%] scale-50 rotate-[35deg] opacity-70' : ''
                }`}
              >
                <Leaf shade={LEAF_SHADES[i % LEAF_SHADES.length]} tilt={(i * 47) % 360} />
              </span>
            </button>
          );
        })}
      </div>

      <div aria-live="polite" className="min-h-24">
        {message && (
          <div className="flex items-start gap-3 rounded-[24px] bg-white/90 p-4 shadow-sm">
            {message.color && <Kodo className="h-12 w-14 shrink-0" colors={FROG_PALETTE[message.color]} />}
            <p className="text-sm text-slate-800">
              {message.color && <strong className="block text-teal-800">{message.fact ? 'Fakta lucu:' : 'Pesan untukmu:'}</strong>}
              {message.text}
            </p>
          </div>
        )}
      </div>

      {done && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-butter/80 p-4">
          <p className="font-bold text-slate-900">Semua katak sudah ditemukan! 🎉 Terima kasih sudah hadir di saat ini.</p>
          <button type="button" className="btn-primary" onClick={restart}>
            Main lagi
          </button>
        </div>
      )}
    </div>
  );
}
