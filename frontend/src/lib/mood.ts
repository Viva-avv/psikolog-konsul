import type { Emotion, MoodFactor, MoodRange } from './types';

// Icons are the frog mood stickers in public/mood/; colors match each frog's body.
export const MOODS = [
  { value: 1, icon: '/mood/mood-1.png', label: 'Sangat buruk', bar: 'bg-mood-1', color: '#b9aee3' },
  { value: 2, icon: '/mood/mood-2.png', label: 'Buruk', bar: 'bg-mood-2', color: '#9fc6e0' },
  { value: 3, icon: '/mood/mood-3.png', label: 'Biasa saja', bar: 'bg-mood-3', color: '#f3d68a' },
  { value: 4, icon: '/mood/mood-4.png', label: 'Baik', bar: 'bg-mood-4', color: '#aed697' },
  { value: 5, icon: '/mood/mood-5.png', label: 'Sangat baik', bar: 'bg-mood-5', color: '#f6aaa4' },
] as const;

/** Nearest mood level for a (possibly fractional) average. */
export const moodInfo = (value: number) => MOODS[Math.min(5, Math.max(1, Math.round(value))) - 1];

export const EMOTIONS: Array<{ key: Emotion; label: string }> = [
  { key: 'senang', label: 'Senang' },
  { key: 'tenang', label: 'Tenang' },
  { key: 'bersyukur', label: 'Bersyukur' },
  { key: 'bersemangat', label: 'Bersemangat' },
  { key: 'bangga', label: 'Bangga' },
  { key: 'lelah', label: 'Lelah' },
  { key: 'cemas', label: 'Cemas' },
  { key: 'sedih', label: 'Sedih' },
  { key: 'marah', label: 'Marah' },
  { key: 'kesepian', label: 'Kesepian' },
  { key: 'stres', label: 'Stres' },
  { key: 'bingung', label: 'Bingung' },
];

export const FACTORS: Array<{ key: MoodFactor; label: string }> = [
  { key: 'tidur', label: 'Tidur' },
  { key: 'olahraga', label: 'Olahraga' },
  { key: 'pekerjaan', label: 'Pekerjaan' },
  { key: 'sekolah', label: 'Sekolah/kuliah' },
  { key: 'keluarga', label: 'Keluarga' },
  { key: 'pasangan', label: 'Pasangan' },
  { key: 'teman', label: 'Teman' },
  { key: 'kesehatan', label: 'Kesehatan' },
  { key: 'keuangan', label: 'Keuangan' },
  { key: 'waktu-sendiri', label: 'Waktu sendiri' },
];

export const emotionLabel = (key: Emotion) => EMOTIONS.find((e) => e.key === key)?.label ?? key;
export const factorLabel = (key: MoodFactor) => FACTORS.find((f) => f.key === key)?.label ?? key;

// Mirrors backend validation (mood.schema.ts / mood.service.ts).
export const MAX_TAGS = 5;
export const MAX_NOTE_CHARS = 2000;
export const MAX_BACKFILL_DAYS = 30;
export const MIN_INSIGHT_ENTRIES = 3;
export const RANGES: MoodRange[] = [7, 30, 90];

/** Short weekday names indexed by Date#getUTCDay (0 = Minggu). */
export const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Writing prompts matched to how the day felt. */
export const JOURNAL_PROMPTS: Record<number, string[]> = {
  1: [
    'Apa yang paling berat hari ini? Tulis apa adanya, tidak perlu rapi.',
    'Apa yang sedang kamu butuhkan saat ini, sekecil apa pun?',
    'Siapa atau apa yang bisa sedikit menemanimu hari ini?',
  ],
  2: [
    'Apa yang membuat hari ini terasa kurang baik?',
    'Bagian mana dari hari ini yang masih bisa kamu kendalikan?',
    'Kalau sahabatmu mengalami hari seperti ini, apa yang akan kamu katakan padanya?',
  ],
  3: [
    'Apa satu hal yang menarik perhatianmu hari ini?',
    'Apa yang membuat hari ini terasa biasa saja?',
    'Apa satu hal kecil yang bisa membuat besok sedikit lebih baik?',
  ],
  4: [
    'Apa yang berjalan baik hari ini?',
    'Siapa yang membuat harimu terasa lebih ringan?',
    'Apa yang kamu lakukan hari ini yang ingin kamu ulangi?',
  ],
  5: [
    'Apa yang membuat hari ini terasa sangat baik?',
    'Momen apa dari hari ini yang ingin kamu ingat?',
    'Kekuatan apa dalam dirimu yang terlihat hari ini?',
  ],
};

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's calendar date (YYYY-MM-DD) in Asia/Jakarta, matching the server. */
export function todayLocal(): string {
  const p = Object.fromEntries(dayFormatter.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const shortDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const formatShortDate = (date: string) => shortDate.format(new Date(`${date}T00:00:00Z`));
