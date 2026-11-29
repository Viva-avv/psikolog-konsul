import { z } from 'zod';
import { MAX_ACCESSORIES, MAX_FACE, MAX_SCENE } from './wardrobe.catalog';

export const GAME_SLUGS = ['napas-tenang', 'rawat-kolam', 'cari-katak', 'warnai-katak'] as const;
export type GameSlug = (typeof GAME_SLUGS)[number];

// Mood checks are optional: users may skip them and still have the session count.
const mood = z.number().int().min(1).max(5).nullable().default(null);

export const sessionSchema = z.object({
  game: z.enum(GAME_SLUGS),
  moodBefore: mood,
  moodAfter: mood,
  durationSec: z.number().int().min(5).max(3600),
});

export type SessionInput = z.infer<typeof sessionSchema>;

/** Encrypted at rest in RelaxSession.contentEnc. */
export type RelaxContent = SessionInput;

const itemCode = z.string().min(1).max(40);

export const outfitSchema = z.object({
  body: itemCode,
  face: z.array(itemCode).max(MAX_FACE).default([]),
  outfit: itemCode.nullable().default(null),
  hat: itemCode.nullable().default(null),
  accessories: z.array(itemCode).max(MAX_ACCESSORIES).default([]),
  scene: z.array(itemCode).max(MAX_SCENE).default([]),
  theme: itemCode.nullable().default(null),
});

export const purchaseSchema = z.object({ item: itemCode });
