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
