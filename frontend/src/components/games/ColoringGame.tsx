'use client';

import { useState, type KeyboardEvent } from 'react';
import { KODO_BODY, KODO_OUTLINE } from '@/components/Kodo';
import { COLORING_PALETTE } from '@/lib/games';
import type { GameContext } from './types';

type Region = 'bg' | 'pad' | 'body' | 'belly' | 'cheekL' | 'cheekR' | 'petals' | 'center';

const LABELS: Record<Region, string> = {
  bg: 'latar',
  pad: 'daun teratai',
  body: 'badan katak',
  belly: 'perut katak',
  cheekL: 'pipi kiri',
  cheekR: 'pipi kanan',
  petals: 'kelopak bunga',
  center: 'tengah bunga',
};

const BLANK: Record<Region, string> = {
  bg: '#fffdf7',
  pad: '#ffffff',
  body: '#ffffff',
  belly: '#ffffff',
  cheekL: '#ffffff',
  cheekR: '#ffffff',
  petals: '#ffffff',
  center: '#ffffff',
};

// Frog line art reuses Kodo's body, scaled up inside a 240x230 canvas.
const FROG_TRANSFORM = 'translate(18 25) scale(1.7)';
const FLOWER = { x: 66, y: 40 };
const PETAL_ANGLES = [0, 72, 144, 216, 288];

const regionClass =
  'cursor-pointer outline-none transition-[fill] duration-300 focus-visible:stroke-teal-600 focus-visible:[stroke-width:5] motion-reduce:transition-none';

/** Calm coloring page: pick a pastel and tap any part of the frog. No goal, no score. */
export function ColoringGame({ play }: GameContext) {
  const [color, setColor] = useState(COLORING_PALETTE[0].value);
  const [fills, setFills] = useState(BLANK);

  function fill(region: Region) {
    setFills((f) => ({ ...f, [region]: color }));
    play('plop');
  }

  function randomize() {
    const pick = () => COLORING_PALETTE[Math.floor(Math.random() * COLORING_PALETTE.length)].value;
    setFills({ bg: '#fffdf7', pad: pick(), body: pick(), belly: pick(), cheekL: '#f9cbc6', cheekR: '#f9cbc6', petals: pick(), center: pick() });
    play('sparkle');
  }

  const region = (r: Region) => ({
    role: 'button',
    tabIndex: 0,
    'aria-label': `Warnai ${LABELS[r]}`,
    onClick: () => fill(r),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fill(r);
      }
    },
    className: regionClass,
    style: { fill: fills[r] },
    stroke: KODO_OUTLINE,
  });

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="rounded-[28px] border border-slate-100 bg-white/80 p-3 shadow-sm">
        <svg viewBox="0 0 240 230" className="mx-auto w-full max-w-md" aria-label="Gambar katak untuk diwarnai">
          <rect x="3" y="3" width="234" height="224" rx="26" strokeWidth="2" {...region('bg')} />
          <ellipse cx="120" cy="196" rx="104" ry="24" strokeWidth="3" {...region('pad')} />

          <g transform={FROG_TRANSFORM}>
            <path d={KODO_BODY} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" {...region('body')} />
            <ellipse cx="60" cy="74" rx="22" ry="16" strokeWidth="2.5" vectorEffect="non-scaling-stroke" {...region('belly')} />
            <ellipse cx="25" cy="44" rx="6.5" ry="4" strokeWidth="2" vectorEffect="non-scaling-stroke" {...region('cheekL')} />
            <ellipse cx="95" cy="44" rx="6.5" ry="4" strokeWidth="2" vectorEffect="non-scaling-stroke" {...region('cheekR')} />

            <g pointerEvents="none" aria-hidden>
              <ellipse cx="36" cy="33" rx="5" ry="6" fill="#1f2a22" />
              <ellipse cx="84" cy="33" rx="5" ry="6" fill="#1f2a22" />
              <circle cx="37.7" cy="30.5" r="1.6" fill="#fff" />
              <circle cx="85.7" cy="30.5" r="1.6" fill="#fff" />
              <g fill="none" stroke={KODO_OUTLINE} strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke">
                <path d="M53 37.5c1.2 3 4.6 3.4 7 .6 2.4 2.8 5.8 2.4 7-.6" vectorEffect="non-scaling-stroke" />
                <path d="M29 54c-3.5 6-1.5 11.5 6.5 13" vectorEffect="non-scaling-stroke" />
                <path d="M91 54c3.5 6 1.5 11.5-6.5 13" vectorEffect="non-scaling-stroke" />
              </g>
            </g>
          </g>

          <g {...region('petals')} strokeWidth="2">
            {PETAL_ANGLES.map((a) => (
              <circle
                key={a}
                cx={FLOWER.x + 9 * Math.cos((a * Math.PI) / 180)}
                cy={FLOWER.y + 9 * Math.sin((a * Math.PI) / 180)}
                r="7.5"
              />
            ))}
          </g>
          <circle cx={FLOWER.x} cy={FLOWER.y} r="5.5" strokeWidth="2" {...region('center')} />
        </svg>
      </div>

      <div className="space-y-4">
        <div>
          <p className="mb-2 text-sm font-bold text-slate-900">Pilih warna</p>
          <div role="group" aria-label="Palet warna" className="grid grid-cols-6 gap-2 md:grid-cols-4">
            {COLORING_PALETTE.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={c.name}
                aria-pressed={color === c.value}
                onClick={() => setColor(c.value)}
                className={`aspect-square rounded-full border-2 transition hover:scale-105 ${
                  color === c.value ? 'border-slate-700 ring-4 ring-teal-200' : 'border-white shadow-xs'
                }`}
                style={{ background: c.value }}
              />
            ))}
          </div>
        </div>
        <p className="text-sm text-slate-600">
          Ketuk bagian mana saja untuk mewarnainya. Tidak ada benar atau salah, nikmati saja warnanya.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={randomize}>
            Warna acak
          </button>
          <button type="button" className="btn-secondary" onClick={() => setFills(BLANK)}>
            Mulai ulang
          </button>
        </div>
      </div>
    </div>
  );
}
