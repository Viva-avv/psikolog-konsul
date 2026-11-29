'use client';

import { useId, type ReactNode } from 'react';
import { KODO_BODY, KODO_OUTLINE, type FrogColors } from '@/components/Kodo';

/**
 * Every layer shares this stage: Kodo's body sits at its native 0..120 x 0..100 coordinates, with room above for
 * hats and around for decorations. PNG layers in public/dandan/ are 800x800 renders of exactly this viewBox, so
 * all layers can be stacked with `position: absolute; inset: 0`.
 */
export const STAGE = { x: -40, y: -62, size: 200 } as const;
export const STAGE_VIEWBOX = `${STAGE.x} ${STAGE.y} ${STAGE.size} ${STAGE.size}`;

export type Layer = { z: number; src: string } | { z: number; svg: ReactNode };

export interface ItemArt {
  layers: Layer[];
  /** Thumbnail crop (viewBox) in stage coordinates. */
  box: string;
  /** Draw Kodo behind the thumbnail so face items and clothes read clearly. */
  onFrog?: boolean;
}

/** Bottom-to-top stacking order. */
export const Z = {
  backdrop: 0,
  plants: 10,
  bench: 12,
  lantern: 14,
  pond: 16,
  body: 20,
  outfit: 22,
  front: 24,
  eyeshadow: 26,
  face: 28,
  cheeks: 30,
  lashes: 32,
  stickers: 33,
  neck: 40,
  scarf: 42,
  glasses: 50,
  hat: 60,
  headAccessory: 64,
  butterfly: 70,
  foreground: 80,
} as const;

const O = KODO_OUTLINE;
const cleanId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');
const png = (code: string, z: number): Layer => ({ z, src: `/dandan/${code}.png` });

/** Four-point sparkle centred on (x, y). */
const sparkle = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

function star5(x: number, y: number, r: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const d = i % 2 ? r * 0.48 : r;
    return `${(x + d * Math.cos(a)).toFixed(2)} ${(y + d * Math.sin(a)).toFixed(2)}`;
  });
  return `M${pts.join('L')}Z`;
}

// ---------------------------------------------------------------- Kodo

export function FrogBody({ colors }: { colors: FrogColors }) {
  const clip = `kodo-body-${cleanId(useId())}`;
  return (
    <>
      <defs>
        <clipPath id={clip}>
          <path d={KODO_BODY} />
        </clipPath>
      </defs>
      <ellipse cx="60" cy="97" rx="48" ry="5" fill={O} opacity="0.12" />
      <g clipPath={`url(#${clip})`}>
        <rect x="0" y="0" width="120" height="100" fill={colors.shade} />
        <path d={KODO_BODY} fill={colors.body} transform="translate(-4 -3)" />
      </g>
      <path d={KODO_BODY} fill="none" stroke={O} strokeWidth="2.5" strokeLinejoin="round" />
    </>
  );
}

/** Outline and little arms, drawn again above clothes so outfits look like they wrap the body. */
export function FrogFront() {
  return (
    <g fill="none" stroke={O} strokeLinecap="round">
      <path d={KODO_BODY} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M29 54c-3.5 6-1.5 11.5 6.5 13" strokeWidth="2.2" />
      <path d="M91 54c3.5 6 1.5 11.5-6.5 13" strokeWidth="2.2" />
    </g>
  );
}

const EYE = '#1f2a22';
const EYES_X = [36, 84];

function RoundEyes({ big = false }: { big?: boolean }) {
  return (
    <g className="origin-center [transform-box:fill-box] motion-safe:animate-kodo-blink">
      {EYES_X.map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="33" rx={big ? 6 : 5} ry={big ? 7 : 6} fill={EYE} />
          <circle cx={x + 1.8} cy="30.4" r={big ? 2.1 : 1.6} fill="#fff" />
          {big && <circle cx={x - 2} cy="36" r="1" fill="#fff" />}
        </g>
      ))}
    </g>
  );
}

/** Lower half of each eye under a lid; `droop` lowers the outer corners (a sad, tired look). */
function LidEyes({ droop = 0 }: { droop?: number }) {
  return (
    <g>
      {EYES_X.map((x) => {
        const outer = x < 60 ? -1 : 1;
        const y = (end: number) => (32.6 + (end === outer ? droop : -droop) / 2).toFixed(2);
        return (
          <g key={x}>
            <path d={`M${x - 5} 33A5 6 0 0 0 ${x + 5} 33Z`} fill={EYE} />
            <path d={`M${x - 6} ${y(-1)}L${x + 6} ${y(1)}`} stroke={O} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );
      })}
    </g>
  );
}

const mouth = { fill: 'none', stroke: O, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Kodo's face mirrors today's check-in, like the mood stickers. Without a check-in Kodo simply looks content. */
export function FrogFace({ mood }: { mood: number | null }) {
  switch (mood) {
    case 1:
      return (
        <g>
          <RoundEyes big />
          {[33, 87].map((x) => (
            <path key={x} d={`M${x} 41.5Q${x + 3} 47 ${x} 50Q${x - 3} 47 ${x} 41.5Z`} fill="#a9d6f5" stroke={O} strokeWidth="1.2" />
          ))}
          <path d="M53 41.5q1.75-2.2 3.5 0t3.5 0t3.5 0t3.5 0" {...mouth} />
        </g>
      );
    case 2:
      return (
        <g>
          <LidEyes droop={2.6} />
          <path d="M54.5 42Q60 37.5 65.5 42" {...mouth} />
          <path d="M101 13Q105.5 19.5 101 22.5Q96.5 19.5 101 13Z" fill="#c7e5f7" stroke={O} strokeWidth="1.2" />
        </g>
      );
    case 3:
      return (
        <g>
          <LidEyes />
          <path d="M55.5 40.5H64.5" {...mouth} />
        </g>
      );
    case 4:
      return (
        <g>
          <RoundEyes />
          <path d="M53 38Q60 45 67 38" {...mouth} strokeWidth="2.2" />
        </g>
      );
    case 5:
      return (
        <g>
          {EYES_X.map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="33" rx="5.5" ry="6.5" fill={EYE} />
              <path d={sparkle(x, 33, 4)} fill="#f9e08a" />
            </g>
          ))}
          <path d="M52.5 37C54 46.5 66 46.5 67.5 37Z" fill="#e98a8a" stroke={O} strokeWidth="2" strokeLinejoin="round" />
          <path d="M56.2 42.6Q60 40.4 63.8 42.6Q60 45.4 56.2 42.6Z" fill="#f8c0bd" />
          <g fill="#f9d769" stroke={O} strokeWidth="1">
            <path d={sparkle(4, -2, 5)} />
            <path d={sparkle(114, -6, 4.5)} />
            <path d={sparkle(119, 13, 3)} />
          </g>
        </g>
      );
    default:
      return (
        <g>
          <RoundEyes />
          <path d="M53 37.5c1.2 3 4.6 3.4 7 .6 2.4 2.8 5.8 2.4 7-.6" {...mouth} />
        </g>
      );
  }
}

export function DefaultBackdrop() {
  const id = `backdrop-${cleanId(useId())}`;
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf8ee" />
          <stop offset="1" stopColor="#e3f1dc" />
        </linearGradient>
      </defs>
      <rect x={STAGE.x} y={STAGE.y} width={STAGE.size} height={STAGE.size} fill={`url(#${id})`} />
      <circle cx="-14" cy="-34" r="22" fill="#fff" opacity="0.55" />
      <circle cx="140" cy="-22" r="13" fill="#fff" opacity="0.5" />
    </>
  );
}

// ---------------------------------------------------------------- Clothes (clipped to the body)

function OnBody({ children }: { children: ReactNode }) {
  const clip = `on-body-${cleanId(useId())}`;
  return (
    <>
      <defs>
        <clipPath id={clip}>
          <path d={KODO_BODY} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>{children}</g>
    </>
  );
}

const NECK = 'M-5 46L36 46Q60 60 84 46L125 46';
const GARMENT = `${NECK}L125 105L-5 105Z`;

function Neckline({ trim }: { trim: string }) {
  return (
    <>
      <path d={NECK} fill="none" stroke={trim} strokeWidth="4" />
      <path d={NECK} fill="none" stroke={O} strokeWidth="1.8" strokeLinejoin="round" transform="translate(0 -2)" />
    </>
  );
}

function Tee() {
  return (
    <OnBody>
      <path d={GARMENT} fill="#fffaf2" />
      {[58, 68, 78, 88].map((y) => (
        <rect key={y} x="-5" y={y} width="130" height="5" fill="#bcd9ef" />
      ))}
      <Neckline trim="#9cc6e6" />
    </OnBody>
  );
}

const DRESS_DOTS = [
  [18, 80],
  [38, 88],
  [58, 79],
  [80, 88],
  [101, 80],
  [28, 95],
  [70, 96],
  [92, 95],
  [48, 97],
];

function Dress() {
  return (
    <OnBody>
      <path d={GARMENT} fill="#f9cbc6" />
      <path d="M-5 70Q60 63 125 70L125 105L-5 105Z" fill="#f5b2ac" />
      {DRESS_DOTS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.8" fill="#fff" opacity="0.9" />
      ))}
      <path d="M-5 65Q60 58 125 65L125 71Q60 64 -5 71Z" fill="#fde3e0" stroke={O} strokeWidth="1.2" />
      <path d="M60 67.5L53 63.5L53 71ZM60 67.5L67 63.5L67 71Z" fill="#f08f8a" stroke={O} strokeWidth="1.1" strokeLinejoin="round" />
      <circle cx="60" cy="67.5" r="1.9" fill="#f08f8a" stroke={O} strokeWidth="1.1" />
      <Neckline trim="#f9cbc6" />
      <g fill="#fff8f4" stroke={O} strokeWidth="1.3" strokeLinejoin="round">
        <path d="M60 53C57.5 59.5 48.5 59.5 46 50.6Q53 53.4 60 53Z" />
        <path d="M60 53C62.5 59.5 71.5 59.5 74 50.6Q67 53.4 60 53Z" />
      </g>
    </OnBody>
  );
}

const PAJAMA_STARS = [
  [22, 62, 3],
  [44, 84, 2.6],
  [92, 64, 3],
  [80, 90, 2.4],
  [26, 90, 2.6],
  [104, 84, 2.6],
  [38, 70, 2],
];

function Pajama() {
  return (
    <OnBody>
      <path d={GARMENT} fill="#d6dcf5" />
      {PAJAMA_STARS.map(([x, y, r]) => (
        <path key={`${x}-${y}`} d={sparkle(x, y, r)} fill="#f9e08a" />
      ))}
      <path d="M101 70a4.5 4.5 0 1 0 3.6 7.4a3.6 3.6 0 1 1-3.6-7.4Z" fill="#f9e08a" />
      <path d="M60 53V105" stroke={O} strokeWidth="1.2" />
      {[62, 72, 82, 92].map((y) => (
        <circle key={y} cx="63.6" cy={y} r="1.8" fill="#fff" stroke={O} strokeWidth="1" />
      ))}
      <Neckline trim="#ffffff" />
    </OnBody>
  );
}

// ---------------------------------------------------------------- Hats & accessories

function Beanie() {
  const ribs = Array.from({ length: 11 }, (_, i) => 20 + i * 8);
  // Top edge of the ribbed band (a quadratic curve peaking at the centre).
  const bandTop = (x: number) => 12 - 4 * (1 - ((x - 60) / 47) ** 2);
  return (
    <g strokeLinejoin="round">
      <path d="M16 22C14-4 32-16 60-16C88-16 106-4 104 22Z" fill="#f4b6c2" stroke={O} strokeWidth="2" />
      <g fill="none" stroke="#e597a8" strokeWidth="1.6" strokeLinecap="round">
        <path d="M38-10C34 0 33 7 34 12" />
        <path d="M60-14V9" />
        <path d="M82-10C86 0 87 7 86 12" />
      </g>
      <path d="M13 12Q60 4 107 12L107 25Q60 17 13 25Z" fill="#ef9fb0" stroke={O} strokeWidth="2" />
      <g stroke="#e08497" strokeWidth="1.4" strokeLinecap="round">
        {ribs.map((x) => (
          <path key={x} d={`M${x} ${(bandTop(x) + 2.2).toFixed(1)}V${(bandTop(x) + 10.8).toFixed(1)}`} />
        ))}
      </g>
      <circle cx="60" cy="-19" r="8" fill="#fde3ea" stroke={O} strokeWidth="2" />
      <path d="M56-21q2-2 4 0M60-16q2-2 4 0" fill="none" stroke="#f4b6c2" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  );
}

const MUSHROOM_SPOTS = [
  [36, -11, 7, 5.5],
  [66, -18, 5, 4],
  [91, -3, 6, 5],
  [21, 5, 3.6, 3],
  [57, 1, 4.6, 3.6],
  [80, 11, 3, 2.4],
];

function MushroomHat() {
  return (
    <g strokeLinejoin="round">
      <path d="M8 20C6-12 30-27 60-27C90-27 114-12 112 20Q60 30 8 20Z" fill="#f4a3a3" stroke={O} strokeWidth="2" />
      {MUSHROOM_SPOTS.map(([x, y, rx, ry]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={rx} ry={ry} fill="#fff8f2" />
      ))}
      <path d="M10 15Q60 26 110 15L111 20Q60 31 9 20Z" fill="#fbf0dc" stroke={O} strokeWidth="1.6" />
    </g>
  );
}

function HeadFlower() {
  return (
    <g transform="translate(22 6) rotate(-12)" stroke={O} strokeWidth="1.3" strokeLinejoin="round">
      <path d="M3 3Q13 0 16 9Q6 11 3 3Z" fill="#9fd18d" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy="-5.8" rx="4" ry="5.2" fill="#fbd0dc" transform={`rotate(${a})`} />
      ))}
      <circle r="3.4" fill="#f9e5a6" />
    </g>
  );
}

function Scarf() {
  return (
    <g stroke={O} strokeWidth="1.8" strokeLinejoin="round">
      <path d="M7 43Q60 57 113 43L114 54Q60 69 6 54Z" fill="#f3a8a0" />
      <path d="M7.5 48.6Q60 63 113.5 48.6" fill="none" stroke="#fde3e0" strokeWidth="2.6" />
      <path d="M82 52L94 51L98 80L85 82Z" fill="#f3a8a0" />
      <g stroke="#fde3e0" strokeWidth="2.4">
        <path d="M83.4 62L95.4 61" />
        <path d="M84.6 72L96.8 70.6" />
      </g>
      <path d="M87 82.5V87M90.5 82V86.5M94 81.5V86" strokeLinecap="round" strokeWidth="1.5" />
    </g>
  );
}

function Eyeshadow() {
  return (
    <g fill="#cdbdf0" opacity="0.85">
      <ellipse cx="36" cy="28.5" rx="8" ry="5.5" />
      <ellipse cx="84" cy="28.5" rx="8" ry="5.5" />
    </g>
  );
}

const LEFT_LASHES = ['M31.6 29.8L28.4 27.8', 'M32.8 27.9L30.6 25.1', 'M34.8 27.1L33.9 23.7'];

function Lashes() {
  return (
    <g stroke={O} strokeWidth="1.6" strokeLinecap="round">
      {LEFT_LASHES.map((d) => (
        <path key={d} d={d} />
      ))}
      <g transform="translate(120 0) scale(-1 1)">
        {LEFT_LASHES.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </g>
  );
}

const LEFT_FRECKLES = [
  [18.5, 49],
  [22.5, 51.2],
  [26, 48.8],
];

function Freckles() {
  return (
    <g fill="#bf8a68" opacity="0.75">
      {LEFT_FRECKLES.flatMap(([x, y]) => [
        <circle key={`l${x}`} cx={x} cy={y} r="1" />,
        <circle key={`r${x}`} cx={120 - x} cy={y} r="1" />,
      ])}
    </g>
  );
}

function StarSticker() {
  const d = star5(101, 25, 5.4);
  return (
    <g strokeLinejoin="round">
      <path d={d} fill="#fff" stroke="#fff" strokeWidth="3.4" />
      <path d={d} fill="#f9e08a" stroke={O} strokeWidth="1.2" />
    </g>
  );
}

const HEART = 'M0 3.6C-5.2 0-5.2-4.6-2.5-4.6C-1-4.6 0-3.5 0-2.4C0-3.5 1-4.6 2.5-4.6C5.2-4.6 5.2 0 0 3.6Z';

function HeartSticker() {
  return (
    <g transform="translate(19 25.5) scale(1.15)" strokeLinejoin="round">
      <path d={HEART} fill="#fff" stroke="#fff" strokeWidth="3" />
      <path d={HEART} fill="#f6aaa4" stroke={O} strokeWidth="1.1" />
    </g>
  );
}

// ---------------------------------------------------------------- Scene

function Pond() {
  return (
    <g>
      <ellipse cx="60" cy="112" rx="112" ry="34" fill="#cfe6ee" stroke="#b3d5e1" strokeWidth="2" />
      <g fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity="0.85">
        <path d="M-26 124q10-4 20 0" />
        <path d="M128 128q9-4 18 0" />
        <path d="M30 128q8-3 16 0" />
      </g>
      <path d="M60 98L123 95.9A64 12 0 1 0 122.6 100.5Z" fill="#9fd18d" stroke={O} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M-20 113L-6 111.5A15 4.5 0 1 0-7 114.6Z" fill="#9fd18d" stroke={O} strokeWidth="1.4" strokeLinejoin="round" />
      <g transform="translate(140 116)" stroke={O} strokeWidth="1.3" strokeLinejoin="round">
        <ellipse cx="0" cy="2" rx="15" ry="4.2" fill="#9fd18d" />
        {[-50, -25, 0, 25, 50].map((a) => (
          <ellipse key={a} cx="0" cy="-6" rx="3.6" ry="7" fill="#f8bfd0" transform={`rotate(${a} 0 1)`} />
        ))}
        <circle cx="0" cy="-2" r="2.4" fill="#f9e5a6" />
      </g>
    </g>
  );
}

function ReedCluster() {
  return (
    <g stroke={O} strokeWidth="1.5" strokeLinejoin="round">
      <path d="M-34 100C-38 74-40 52-35 30C-31 54-29 76-27 100Z" fill="#8fc77f" />
      <path d="M-28 100C-26 80-20 62-12 48C-16 66-19 84-20 100Z" fill="#a9d99a" />
      <path d="M-22 100V24" stroke="#6f9e5f" strokeWidth="2.2" />
      <rect x="-25.5" y="18" width="7" height="22" rx="3.5" fill="#b08968" />
      <path d="M-38 100C-40 86-38 74-32 66C-33 78-33 90-31 100Z" fill="#a9d99a" />
    </g>
  );
}

function Plants() {
  return (
    <g>
      <ReedCluster />
      <g transform="translate(120 4) scale(-1 1)">
        <ReedCluster />
      </g>
    </g>
  );
}

function Bench() {
  return (
    <g transform="translate(140 72)" stroke={O} strokeWidth="1.5" strokeLinejoin="round">
      <rect x="-16" y="-20" width="3.4" height="36" rx="1.2" fill="#b98a63" />
      <rect x="12.6" y="-20" width="3.4" height="36" rx="1.2" fill="#b98a63" />
      <rect x="-19" y="-18" width="38" height="5.5" rx="2" fill="#d9a77c" />
      <rect x="-19" y="-10" width="38" height="5.5" rx="2" fill="#d9a77c" />
      <rect x="-21" y="-1" width="42" height="5.5" rx="2" fill="#e2b48b" />
    </g>
  );
}

const LANTERN_POLE = 'M-30 100V-26Q-30-34-22-34H-14';

function Lantern() {
  return (
    <g>
      <path d={LANTERN_POLE} fill="none" stroke={O} strokeWidth="4.6" strokeLinecap="round" />
      <path d={LANTERN_POLE} fill="none" stroke="#b48a69" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M-14-34V-24" stroke={O} strokeWidth="1.4" />
      <circle cx="-14" cy="-6" r="20" fill="#fff3b0" opacity="0.45" />
      <g stroke={O} strokeLinejoin="round">
        <ellipse cx="-14" cy="-7" rx="11" ry="13" fill="#f9e5a6" strokeWidth="1.8" />
        <ellipse cx="-14" cy="-7" rx="5" ry="13" fill="none" stroke="#e8c66a" strokeWidth="1.3" />
        <rect x="-19" y="-23" width="10" height="4" rx="1.5" fill="#8a6a52" strokeWidth="1.4" />
        <rect x="-19" y="5" width="10" height="4" rx="1.5" fill="#8a6a52" strokeWidth="1.4" />
      </g>
      <path d="M-14 9V16" stroke="#f4a3a3" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

// ---------------------------------------------------------------- VIP themes (preview only)

function Blossom({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx="0" cy={-r * 0.75} r={r * 0.62} fill="#f9c6d3" transform={`rotate(${a})`} />
      ))}
      <circle r={r * 0.35} fill="#f4a3b8" />
    </g>
  );
}

const BLOSSOMS = [
  [-32, -40, 5],
  [-14, -44, 5.5],
  [6, -50, 5],
  [26, -56, 4.5],
  [2, -22, 4.5],
  [-6, -34, 4],
  [16, -42, 3.6],
];

function SakuraBackdrop() {
  const id = `sakura-${cleanId(useId())}`;
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde2eb" />
          <stop offset="1" stopColor="#fbf3ee" />
        </linearGradient>
      </defs>
      <rect x={STAGE.x} y={STAGE.y} width={STAGE.size} height={STAGE.size} fill={`url(#${id})`} />
      <g fill="#f9d3de" opacity="0.7">
        <circle cx="-30" cy="70" r="26" />
        <circle cx="0" cy="78" r="20" />
        <circle cx="132" cy="72" r="24" />
        <circle cx="160" cy="80" r="22" />
      </g>
      <path d="M-42-36C-14-40 6-48 44-60M-4-44C2-34 4-28 2-20" fill="none" stroke={O} strokeWidth="5" strokeLinecap="round" />
      <path d="M-42-36C-14-40 6-48 44-60M-4-44C2-34 4-28 2-20" fill="none" stroke="#9a7259" strokeWidth="3" strokeLinecap="round" />
      {BLOSSOMS.map(([x, y, r]) => (
        <Blossom key={`${x}-${y}`} x={x} y={y} r={r} />
      ))}
    </>
  );
}

const PETALS = [
  [-22, 12, 20],
  [132, 30, -30],
  [104, -34, 50],
  [-6, 74, -10],
  [150, 96, 35],
  [22, -24, 70],
  [146, -4, -60],
];

function SakuraPetals() {
  return (
    <g fill="#f7b9ca" stroke={O} strokeWidth="0.6">
      {PETALS.map(([x, y, a]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2.3" ry="3.4" transform={`rotate(${a} ${x} ${y})`} />
      ))}
    </g>
  );
}

const NIGHT_STARS = [
  [-26, -46, 2.4],
  [10, -54, 1.8],
  [52, -40, 2.2],
  [92, -54, 1.6],
  [150, -6, 2],
  [-34, 6, 1.6],
];

function NightBackdrop() {
  const id = `night-${cleanId(useId())}`;
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#59658f" />
          <stop offset="0.55" stopColor="#8c8cc0" />
          <stop offset="1" stopColor="#c7c1e4" />
        </linearGradient>
      </defs>
      <rect x={STAGE.x} y={STAGE.y} width={STAGE.size} height={STAGE.size} fill={`url(#${id})`} />
      <circle cx="128" cy="-38" r="18" fill="#fdf6d8" opacity="0.25" />
      <circle cx="128" cy="-38" r="11" fill="#fdf6d8" />
      <g fill="#fff" opacity="0.85">
        {NIGHT_STARS.map(([x, y, r]) => (
          <path key={`${x}-${y}`} d={sparkle(x, y, r)} />
        ))}
      </g>
      <path d="M-40 70Q0 46 44 64Q90 44 160 66V138H-40Z" fill="#7c86b8" opacity="0.55" />
    </>
  );
}

const FIREFLIES = [
  [-24, 0],
  [-8, 42],
  [130, 8],
  [148, 58],
  [108, -22],
  [18, -30],
  [152, -16],
  [-30, 72],
];

function Fireflies() {
  return (
    <g>
      {FIREFLIES.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="5" fill="#fff6a8" opacity="0.35" />
          <circle cx={x} cy={y} r="1.7" fill="#fff3a0" />
        </g>
      ))}
    </g>
  );
}

// ---------------------------------------------------------------- Registry

const FACE_BOX = '4 6 112 56';
const BODY_BOX = '-6 -2 132 106';
const HAT_BOX = '4 -32 112 64';

/** Art for every wearable item code. Body colors are drawn by FrogBody and need no entry. */
export const ITEM_ART: Record<string, ItemArt> = {
  blush: { layers: [png('blush', Z.cheeks)], box: FACE_BOX, onFrog: true },
  freckles: { layers: [{ z: Z.cheeks, svg: <Freckles /> }], box: FACE_BOX, onFrog: true },
  'star-sticker': { layers: [{ z: Z.stickers, svg: <StarSticker /> }], box: FACE_BOX, onFrog: true },
  'heart-sticker': { layers: [{ z: Z.stickers, svg: <HeartSticker /> }], box: FACE_BOX, onFrog: true },
  eyeshadow: { layers: [{ z: Z.eyeshadow, svg: <Eyeshadow /> }], box: FACE_BOX, onFrog: true },
  lashes: { layers: [{ z: Z.lashes, svg: <Lashes /> }], box: FACE_BOX, onFrog: true },

  tee: { layers: [{ z: Z.outfit, svg: <Tee /> }], box: BODY_BOX, onFrog: true },
  cardigan: { layers: [png('cardigan', Z.outfit)], box: BODY_BOX, onFrog: true },
  pajama: { layers: [{ z: Z.outfit, svg: <Pajama /> }], box: BODY_BOX, onFrog: true },
  raincoat: { layers: [png('raincoat', Z.outfit)], box: BODY_BOX, onFrog: true },
  dress: { layers: [{ z: Z.outfit, svg: <Dress /> }], box: BODY_BOX, onFrog: true },

  lotus: { layers: [png('lotus', Z.hat)], box: HAT_BOX },
  beanie: { layers: [{ z: Z.hat, svg: <Beanie /> }], box: HAT_BOX },
  straw: { layers: [png('straw', Z.hat)], box: HAT_BOX },
  mushroom: { layers: [{ z: Z.hat, svg: <MushroomHat /> }], box: HAT_BOX },
  'flower-crown': { layers: [png('flower-crown', Z.hat)], box: '10 -24 100 50' },

  bow: { layers: [png('bow', Z.headAccessory)], box: '76 -8 40 34' },
  flower: { layers: [{ z: Z.headAccessory, svg: <HeadFlower /> }], box: '7 -9 36 32' },
  butterfly: { layers: [png('butterfly', Z.butterfly)], box: '102 -24 32 32' },
  glasses: { layers: [png('glasses', Z.glasses)], box: '6 4 108 60', onFrog: true },
  scarf: { layers: [{ z: Z.scarf, svg: <Scarf /> }], box: '0 36 120 54' },
  pearls: { layers: [png('pearls', Z.neck)], box: '24 38 72 44' },

  pond: { layers: [{ z: Z.pond, svg: <Pond /> }], box: '-40 72 200 66' },
  plants: { layers: [{ z: Z.plants, svg: <Plants /> }], box: '-40 10 200 96' },
  lantern: { layers: [{ z: Z.lantern, svg: <Lantern /> }], box: '-44 -40 50 50' },
  bench: { layers: [{ z: Z.bench, svg: <Bench /> }], box: '116 48 48 48' },

  sakura: {
    layers: [
      { z: Z.backdrop, svg: <SakuraBackdrop /> },
      { z: Z.foreground, svg: <SakuraPetals /> },
    ],
    box: STAGE_VIEWBOX,
    onFrog: true,
  },
  fireflies: {
    layers: [
      { z: Z.backdrop, svg: <NightBackdrop /> },
      { z: Z.foreground, svg: <Fireflies /> },
    ],
    box: STAGE_VIEWBOX,
    onFrog: true,
  },
};
