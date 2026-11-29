import { z } from 'zod';
import { MAX_MESSAGE_CHARS } from '../ai/guard';

export const EMOTIONS = [
  'senang',
  'tenang',
  'bersyukur',
  'bersemangat',
  'bangga',
  'lelah',
  'cemas',
  'sedih',
  'marah',
  'kesepian',
  'stres',
  'bingung',
] as const;

export const FACTORS = [
  'tidur',
  'olahraga',
  'pekerjaan',
  'sekolah',
  'keluarga',
  'pasangan',
  'teman',
  'kesehatan',
  'keuangan',
  'waktu-sendiri',
] as const;

export type Emotion = (typeof EMOTIONS)[number];
export type Factor = (typeof FACTORS)[number];

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD')
  .refine((s) => {
    // Rejects impossible dates such as 2026-02-30, which Date would otherwise roll over.
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'Tanggal tidak valid');

const range = z.coerce
  .number()
  .refine((d): d is Range => (RANGES as readonly number[]).includes(d), 'Rentang harus 7, 30, atau 90 hari');

export const dateParams = z.object({ date: isoDate });
export const rangeQuery = z.object({ days: range.default(30) });
export const insightSchema = z.object({ days: range });

export const entrySchema = z.object({
  mood: z.number().int().min(1).max(5),
  emotions: z.array(z.enum(EMOTIONS)).max(5).default([]),
  factors: z.array(z.enum(FACTORS)).max(5).default([]),
  note: z.string().max(MAX_MESSAGE_CHARS).default(''),
});

export type EntryInput = z.infer<typeof entrySchema>;
