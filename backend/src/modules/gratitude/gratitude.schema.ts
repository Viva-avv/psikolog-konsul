import { z } from 'zod';

export const PAPER_SHAPES = ['heart', 'star', 'leaf', 'square'] as const;
export const PAPER_COLORS = ['peach', 'lavender', 'sky', 'sage'] as const;
export type PaperShape = (typeof PAPER_SHAPES)[number];
export type PaperColor = (typeof PAPER_COLORS)[number];

export const MAX_GRATITUDE_CHARS = 300;

/**
 * The jar keeps its oldest notes at the bottom (positions 0..JAR_BASE-1) and recycles its top rows
 * (JAR_TOP slots) for the newest ones once it is full, like a real jar topped up over time.
 */
export const JAR_BASE = 25;
export const JAR_TOP = 10;

export const noteSchema = z.object({
  // No minimum length: one word is enough.
  text: z
    .string()
    .trim()
    .min(1, 'Tulis satu hal kecil dulu, ya')
    .max(MAX_GRATITUDE_CHARS, `Maksimal ${MAX_GRATITUDE_CHARS} karakter`),
  shape: z.enum(PAPER_SHAPES),
  color: z.enum(PAPER_COLORS),
});

export type NoteInput = z.infer<typeof noteSchema>;

export const noteParams = z.object({ id: z.string().uuid() });
export const randomQuery = z.object({ exclude: z.string().uuid().optional() });

// ---------- "Hias toples" (jar decoration) ----------

export const JAR_THEMES = ['classic', 'senja'] as const;
export const PAPER_MOTIFS = ['plain', 'origami'] as const;
export const LID_DECORATIONS = ['plain', 'ribbon'] as const;

export const decorSchema = z.object({
  theme: z.enum(JAR_THEMES),
  motif: z.enum(PAPER_MOTIFS),
  lid: z.enum(LID_DECORATIONS),
});
export type JarDecor = z.infer<typeof decorSchema>;

/** The free look, also what a jar falls back to when a Plus membership ends. */
export const FREE_DECOR: JarDecor = { theme: 'classic', motif: 'plain', lid: 'plain' };

/**
 * Personalisation that needs Ruang Pulih Plus: the "Langit Senja" theme, origami paper motif and ribbon on the lid.
 * Writing, choosing a paper's shape and colour, and reading every note stay free.
 */
export const PLUS_DECOR: { [K in keyof JarDecor]: ReadonlyArray<JarDecor[K]> } = {
  theme: ['senja'],
  motif: ['origami'],
  lid: ['ribbon'],
};

export const needsPlus = (decor: JarDecor) =>
  (Object.keys(PLUS_DECOR) as Array<keyof JarDecor>).some((k) => (PLUS_DECOR[k] as readonly string[]).includes(decor[k]));

const DECOR_OPTIONS = { theme: JAR_THEMES, motif: PAPER_MOTIFS, lid: LID_DECORATIONS } as const;

/** A stored look, field by field; anything unknown (e.g. a retired theme) falls back to the free look. */
export function readDecor(row: Partial<Record<keyof JarDecor, string>> | null): JarDecor {
  const pick = <K extends keyof JarDecor>(k: K) =>
    ((DECOR_OPTIONS[k] as readonly string[]).includes(row?.[k] ?? '') ? row![k] : FREE_DECOR[k]) as JarDecor[K];
  return { theme: pick('theme'), motif: pick('motif'), lid: pick('lid') };
}

/** What to draw: without Plus, each Plus-only choice shows as the free look (the choice itself stays saved). */
export function effectiveDecor(saved: JarDecor, plus: boolean): JarDecor {
  if (plus) return saved;
  const out = { ...saved };
  for (const k of Object.keys(PLUS_DECOR) as Array<keyof JarDecor>) {
    if ((PLUS_DECOR[k] as readonly string[]).includes(saved[k])) Object.assign(out, { [k]: FREE_DECOR[k] });
  }
  return out;
}
