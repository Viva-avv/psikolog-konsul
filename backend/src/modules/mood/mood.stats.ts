import type { Emotion, Factor } from './mood.schema';
import type { GameSlug } from '../games/games.schema';

// Check-ins belong to the user's calendar day, not the UTC day.
export const TIME_ZONE = 'Asia/Jakarta';

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar date (YYYY-MM-DD) in the platform time zone. */
export function localDate(at = new Date()): string {
  const p = Object.fromEntries(dayFormatter.formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const toDbDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const fromDbDate = (d: Date) => d.toISOString().slice(0, 10);
/** 0 = Sunday ... 6 = Saturday. */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export interface DayMood {
  date: string;
  mood: number;
  emotions: Emotion[];
  factors: Factor[];
  crisis: boolean;
}

/** One relaxation game session, dated by its local calendar day. */
export interface RelaxRecord {
  date: string;
  game: GameSlug;
  moodBefore: number | null;
  moodAfter: number | null;
}

// Last-7-day average at or below this (with enough check-ins) prompts a gentle suggestion to seek support.
const LOW_MOOD_AVERAGE = 2;
const LOW_MOOD_MIN_ENTRIES = 3;
// Choosing "Sangat buruk" this often in 7 days (daily check-ins plus before/after game checks) does the same.
const VERY_BAD_PICKS = 3;

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** Consecutive check-in days ending today, or yesterday if today has no check-in yet. */
export function currentStreak(dates: string[], today: string): number {
  const set = new Set(dates);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Summarises the window [today - days + 1, today]. Entries from the preceding window of the same length
 * only feed `previousAverage`.
 */
export function summarize(entries: DayMood[], today: string, days: number, relax: RelaxRecord[] = []) {
  const from = addDays(today, -(days - 1));
  const previousFrom = addDays(from, -days);
  const recentFrom = addDays(today, -6);
  const current = entries.filter((e) => e.date >= from && e.date <= today);
  const previous = entries.filter((e) => e.date >= previousFrom && e.date < from);
  const byDate = new Map(current.map((e) => [e.date, e.mood]));

  const emotionCounts = new Map<Emotion, number>();
  const factorMoods = new Map<Factor, number[]>();
  for (const e of current) {
    for (const k of e.emotions) emotionCounts.set(k, (emotionCounts.get(k) ?? 0) + 1);
    for (const k of e.factors) factorMoods.set(k, [...(factorMoods.get(k) ?? []), e.mood]);
  }

  const recent = current.filter((e) => e.date >= recentFrom).map((e) => e.mood);
  const recentAverage = mean(recent);
  const crisis = current.some((e) => e.crisis);
  const lowMood = recent.length >= LOW_MOOD_MIN_ENTRIES && recentAverage !== null && recentAverage <= LOW_MOOD_AVERAGE;
  const veryBadPicks = [
    ...recent,
    ...relax.filter((r) => r.date >= recentFrom && r.date <= today).flatMap((r) => [r.moodBefore, r.moodAfter]),
  ].filter((m) => m === 1).length;

  return {
    days,
    from,
    to: today,
    entryCount: current.length,
    average: mean(current.map((e) => e.mood)),
    previousAverage: mean(previous.map((e) => e.mood)),
    series: Array.from({ length: days }, (_, i) => {
      const date = addDays(from, i);
      return { date, mood: byDate.get(date) ?? null };
    }),
    /** Index 0 = mood 1 ... index 4 = mood 5. */
    distribution: [1, 2, 3, 4, 5].map((m) => current.filter((e) => e.mood === m).length),
    emotions: [...emotionCounts]
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)),
    factors: [...factorMoods]
      .map(([key, moods]) => ({ key, count: moods.length, average: mean(moods) as number }))
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)),
    weekdays: Array.from({ length: 7 }, (_, day) => {
      const moods = current.filter((e) => weekday(e.date) === day).map((e) => e.mood);
      return { day, count: moods.length, average: mean(moods) };
    }),
    relax: summarizeRelax(relax.filter((r) => r.date >= from && r.date <= today)),
    crisis,
    support: crisis || lowMood || veryBadPicks >= VERY_BAD_PICKS,
  };
}

/** Before/after mood change for game sessions; only sessions with both checks count towards averages. */
function summarizeRelax(sessions: RelaxRecord[]) {
  const rated = sessions.filter(
    (s): s is RelaxRecord & { moodBefore: number; moodAfter: number } => s.moodBefore !== null && s.moodAfter !== null,
  );
  const games = new Map<GameSlug, typeof rated>();
  for (const s of rated) games.set(s.game, [...(games.get(s.game) ?? []), s]);
  return {
    sessions: sessions.length,
    rated: rated.length,
    averageBefore: mean(rated.map((s) => s.moodBefore)),
    averageAfter: mean(rated.map((s) => s.moodAfter)),
    averageChange: mean(rated.map((s) => s.moodAfter - s.moodBefore)),
    improved: rated.filter((s) => s.moodAfter > s.moodBefore).length,
    games: [...games]
      .map(([game, list]) => ({ game, rated: list.length, averageChange: mean(list.map((s) => s.moodAfter - s.moodBefore)) }))
      .sort((a, b) => b.rated - a.rated || a.game.localeCompare(b.game)),
  };
}

export type MoodSummary = ReturnType<typeof summarize>;
