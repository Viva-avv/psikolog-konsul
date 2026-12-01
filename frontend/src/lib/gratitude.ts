import type { JarDecor, JarTheme, LidDecoration, PaperColor, PaperMotif, PaperShape } from './types';

export const MAX_GRATITUDE_CHARS = 300;

export const PAPER_SHAPES: Array<{ key: PaperShape; label: string }> = [
  { key: 'heart', label: 'Hati' },
  { key: 'star', label: 'Bintang' },
  { key: 'leaf', label: 'Daun' },
  { key: 'square', label: 'Persegi lipat' },
];

/** Pastel papers; `edge` outlines the paper and `fold` shades its creases. */
export const PAPER_COLORS: Array<{ key: PaperColor; label: string; fill: string; edge: string; fold: string }> = [
  { key: 'peach', label: 'Persik', fill: '#fbd3bd', edge: '#d98f6c', fold: '#f4b796' },
  { key: 'lavender', label: 'Lavender', fill: '#e1d7f5', edge: '#9d88cf', fold: '#c8b8ec' },
  { key: 'sky', label: 'Biru langit', fill: '#cfe6f5', edge: '#7fb0d1', fold: '#aed0e9' },
  { key: 'sage', label: 'Hijau sage', fill: '#d6e8cc', edge: '#86b475', fold: '#b9d6a9' },
];

export const paperColor = (key: PaperColor) => PAPER_COLORS.find((c) => c.key === key) ?? PAPER_COLORS[0];
export const shapeLabel = (key: PaperShape) => PAPER_SHAPES.find((s) => s.key === key)?.label ?? key;

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** A random paper, always different from the current one so "Pilih acak" visibly changes something. */
export function randomPaper(current?: { shape: PaperShape; color: PaperColor }) {
  for (;;) {
    const next = { shape: pick(PAPER_SHAPES).key, color: pick(PAPER_COLORS).key };
    if (!current || next.shape !== current.shape || next.color !== current.color) return next;
  }
}

// ---------- "Hias toples" ----------
// Must match the options in backend/src/modules/gratitude/gratitude.schema.ts. Options marked `plus` need
// Ruang Pulih Plus; without it the jar shows the free look, and every note stays readable.

export const FREE_DECOR: JarDecor = { theme: 'classic', motif: 'plain', lid: 'plain' };

export interface JarThemeArt {
  key: JarTheme;
  label: string;
  plus: boolean;
  /** Gradient stops of the card around the jar. */
  card: string;
  /** Option chip in the "Hias toples" panel. */
  swatch: string;
  glass: { top: string; bottom: string; edge: string };
  ribbon: { fill: string; edge: string };
  lid: { fill: string; edge: string; stripe: string; rim: string };
  /** Small evening stars behind the glass. */
  stars: boolean;
}

export const JAR_THEMES: JarThemeArt[] = [
  {
    key: 'classic',
    label: 'Klasik',
    plus: false,
    card: 'from-cream via-butter/70 to-blush/60',
    swatch: 'linear-gradient(135deg, #fbf8ee, #f8ebc0 55%, #f4d3d3)',
    glass: { top: '#eaf5f8', bottom: '#eaf5f8', edge: '#86aebd' },
    ribbon: { fill: '#f4c4c4', edge: '#d99a9a' },
    lid: { fill: '#b9dfaa', edge: '#5f8f53', stripe: '#8fc77f', rim: '#a9d99a' },
    stars: false,
  },
  {
    key: 'senja',
    label: 'Langit Senja',
    plus: true,
    card: 'from-[#fde2c4] via-[#f6cdd6] to-[#cdc4ee]',
    swatch: 'linear-gradient(160deg, #b9addf, #f3c3cf 55%, #fdd9b5)',
    glass: { top: '#d6cdf3', bottom: '#ffdcc2', edge: '#a98bb3' },
    ribbon: { fill: '#f6bf98', edge: '#cf8a5c' },
    lid: { fill: '#d6c9f1', edge: '#6f5aa6', stripe: '#b5a3e3', rim: '#c7b8ee' },
    stars: true,
  },
];

export const PAPER_MOTIFS: Array<{ key: PaperMotif; label: string; plus: boolean }> = [
  { key: 'plain', label: 'Polos', plus: false },
  { key: 'origami', label: 'Origami', plus: true },
];

export const LID_DECORATIONS: Array<{ key: LidDecoration; label: string; plus: boolean }> = [
  { key: 'plain', label: 'Tanpa hiasan', plus: false },
  { key: 'ribbon', label: 'Pita', plus: true },
];

export const jarTheme = (key: JarTheme) => JAR_THEMES.find((t) => t.key === key) ?? JAR_THEMES[0];

export const decorNeedsPlus = (d: JarDecor) =>
  jarTheme(d.theme).plus ||
  Boolean(PAPER_MOTIFS.find((m) => m.key === d.motif)?.plus) ||
  Boolean(LID_DECORATIONS.find((l) => l.key === d.lid)?.plus);

// ---------- Jar layout ----------
// Drawn in a 200 x 240 box. Must match JAR_BASE / JAR_TOP in backend/src/modules/gratitude/gratitude.schema.ts:
// the oldest notes stay at the bottom and, once the jar is full, the newest recycle the top two rows.
export const JAR_WIDTH = 200;
export const JAR_HEIGHT = 240;
export const PAPER_SIZE = 30;
const JAR_BASE = 25;
const JAR_TOP = 10;
const ROW_SLOTS = 5;
/** Centre first, then outward, so the first paper lands in the middle of the floor. */
const ROW_X = [100, 73, 127, 48, 152];
const FLOOR_Y = 206;
const ROW_STEP = 18.5;
/** Where a falling paper appears: above the jar's mouth. */
const DROP_START = { x: 100, y: -24 };

export const slotOf = (position: number) =>
  position < JAR_BASE ? position : JAR_BASE + ((position - JAR_BASE) % JAR_TOP);

/** Small deterministic random numbers per note, so the pile looks natural but never reshuffles. */
function seeded(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export interface PaperSpot {
  /** Centre of the paper in jar units. */
  x: number;
  y: number;
  tilt: number;
  /** Start of the fall relative to the resting place, in % of the paper's own size (CSS translate). */
  dropX: number;
  dropY: number;
}

export function paperSpot(paper: { id: string; position: number }): PaperSpot {
  const slot = slotOf(paper.position);
  const row = Math.floor(slot / ROW_SLOTS);
  const column = slot % ROW_SLOTS;
  const rand = seeded(paper.id);
  const jitter = (n: number) => (rand() * 2 - 1) * n;
  // The floor's outer papers sit a little higher, clear of the jar's rounded bottom corners.
  const corner = row === 0 && column >= 3 ? 5 : 0;
  const x = clamp(ROW_X[column] + jitter(7), 46, 154);
  const y = FLOOR_Y - row * ROW_STEP - corner + jitter(3);
  const tilt = paper.position === 0 ? jitter(8) : jitter(28);
  return {
    x,
    y,
    tilt,
    dropX: ((DROP_START.x - x) / PAPER_SIZE) * 100,
    dropY: ((DROP_START.y - y) / PAPER_SIZE) * 100,
  };
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
