import type { Request } from 'express';
import type { MoodEntry } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { complete } from '../../lib/llm';
import { decryptJson, encryptJson } from '../../lib/crypto';
import { audit } from '../../lib/audit';
import { AppError, badRequest, conflict, notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { requireConsent } from '../consents/consents.service';
import { CRISIS_RESOURCES, keywordCheck, recordIncident } from '../ai/crisis/detector';
import { filterOutput, sanitizeInput, stripMarkdown } from '../ai/guard';
import { guardedCompletion } from '../ai/chat.service';
import { JOURNAL_REFLECTION_PROMPT, MOOD_INSIGHT_PROMPT } from '../ai/prompts';
import type { Emotion, EntryInput, Factor, Range } from './mood.schema';
import type { RelaxContent } from '../games/games.schema';
import { rewardHabits } from '../games/rewards';
import {
  addDays,
  currentStreak,
  fromDbDate,
  localDate,
  summarize,
  toDbDate,
  type DayMood,
  type RelaxRecord,
} from './mood.stats';

/** Encrypted at rest in MoodEntry.contentEnc. */
interface StoredEntry {
  mood: number;
  emotions: Emotion[];
  factors: Factor[];
  note: string;
  reflection: string | null;
  /** Journal text tripped crisis detection: AI features are replaced by crisis resources. */
  crisis: boolean;
}

export const MAX_BACKFILL_DAYS = 30;
const MIN_INSIGHT_ENTRIES = 3;
const STREAK_LOOKBACK = 366;
const DAY_MS = 24 * 60 * 60 * 1000;
const MOOD_LABELS = ['sangat buruk', 'buruk', 'biasa saja', 'baik', 'sangat baik'];
const WEEKDAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const crisisResponse = () => ({ type: 'CRISIS' as const, crisis: CRISIS_RESOURCES });
const aiUnavailable = () => new AppError(503, 'AI_UNAVAILABLE', 'Layanan AI sedang tidak tersedia, coba lagi nanti');
const label = (key: string) => key.replace(/-/g, ' ');
const decode = (row: MoodEntry) => decryptJson<StoredEntry>(row.contentEnc);
const content = (s: Pick<StoredEntry, 'mood' | 'emotions' | 'factors' | 'note'>) =>
  JSON.stringify([s.mood, s.emotions, s.factors, s.note]);

function present(row: MoodEntry, s: StoredEntry) {
  return {
    id: row.id,
    date: fromDbDate(row.entryDate),
    mood: s.mood,
    emotions: s.emotions,
    factors: s.factors,
    note: s.note,
    reflection: s.reflection,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function findByDate(userId: string, date: string) {
  return prisma.moodEntry.findUnique({ where: { userId_entryDate: { userId, entryDate: toDbDate(date) } } });
}

/**
 * Writes only if the entry is unchanged since it was read, so a slow AI call cannot overwrite an edit
 * made in the meantime. Returns the new updatedAt, or null if the entry changed.
 */
async function writeIfUnchanged(row: MoodEntry, stored: StoredEntry) {
  const updatedAt = new Date();
  const { count } = await prisma.moodEntry.updateMany({
    where: { id: row.id, updatedAt: row.updatedAt },
    data: { contentEnc: encryptJson(stored), updatedAt },
  });
  return count ? updatedAt : null;
}

export async function listEntries(userId: string, days: Range) {
  const today = localDate();
  const rows = await prisma.moodEntry.findMany({
    where: { userId, entryDate: { gte: toDbDate(addDays(today, -(days - 1))), lte: toDbDate(today) } },
    orderBy: { entryDate: 'desc' },
  });
  return rows.map((r) => present(r, decode(r)));
}

export async function getEntry(userId: string, date: string) {
  const row = await findByDate(userId, date);
  return row ? present(row, decode(row)) : null;
}

/** One check-in per day: creates or replaces the entry for `date`. */
export async function saveEntry(req: Request, userId: string, date: string, input: EntryInput) {
  await requireConsent(userId, 'STORE_JOURNAL');
  const today = localDate();
  if (date > today) throw badRequest('Tidak bisa mencatat untuk tanggal yang akan datang');
  if (date < addDays(today, -MAX_BACKFILL_DAYS)) {
    throw badRequest(`Catatan hanya bisa diisi atau diubah hingga ${MAX_BACKFILL_DAYS} hari ke belakang`);
  }

  const note = sanitizeInput(input.note);
  const existing = await findByDate(userId, date);
  const previous = existing ? decode(existing) : null;
  // Deterministic keyword layer only; the LLM classifier runs when AI reflection is requested.
  const risk = note ? keywordCheck(note) : ({ isCrisis: false } as const);
  const next = { mood: input.mood, emotions: [...new Set(input.emotions)], factors: [...new Set(input.factors)], note };
  const stored: StoredEntry = {
    ...next,
    // A reflection is only kept while it still describes what the user wrote.
    reflection: previous && content(previous) === content(next) ? previous.reflection : null,
    crisis: risk.isCrisis || (previous?.note === note && previous.crisis),
  };

  const contentEnc = encryptJson(stored);
  const entryDate = toDbDate(date);
  const row = await prisma.moodEntry.upsert({
    where: { userId_entryDate: { userId, entryDate } },
    create: { userId, entryDate, contentEnc },
    update: { contentEnc },
  });
  if (risk.isCrisis) await recordIncident(userId, 'JOURNAL', risk);
  await audit(req, { action: existing ? 'mood.update' : 'mood.create', entityType: 'MoodEntry', entityId: row.id });
  // Writing a journal or noting gratitude ("jurnal syukur") earns the journal reward on top of the check-in.
  const journaled = Boolean(note) || next.emotions.includes('bersyukur');
  const seedsEarned = await rewardHabits(userId, journaled ? ['checkIn', 'journal'] : ['checkIn']);

  return { entry: present(row, stored), seedsEarned, ...(risk.isCrisis && { crisis: CRISIS_RESOURCES }) };
}

export async function deleteEntry(req: Request, userId: string, date: string) {
  const row = await findByDate(userId, date);
  if (!row) throw notFound('Catatan tidak ditemukan');
  await prisma.moodEntry.delete({ where: { id: row.id } });
  await audit(req, { action: 'mood.delete', entityType: 'MoodEntry', entityId: row.id });
}

/** AI reflection on one journal entry. The user's free text goes through both crisis layers first. */
export async function reflect(userId: string, date: string) {
  await requireConsent(userId, 'AI_PROCESSING');
  const row = await findByDate(userId, date);
  if (!row) throw notFound('Catatan tidak ditemukan');
  const stored = decode(row);
  if (!stored.note) throw badRequest('Tulis jurnal terlebih dahulu untuk mendapatkan refleksi AI');
  if (stored.crisis) return crisisResponse();

  const journal = {
    suasanaHati: `${stored.mood} (${MOOD_LABELS[stored.mood - 1]})`,
    emosi: stored.emotions.map(label),
    faktor: stored.factors.map(label),
    catatan: stored.note,
  };
  const result = await guardedCompletion([stored.note], {
    system: JOURNAL_REFLECTION_PROMPT,
    messages: [{ role: 'user', content: `<jurnal>${JSON.stringify(journal)}</jurnal>` }],
    maxTokens: 400,
  });

  if ('crisis' in result) {
    await writeIfUnchanged(row, { ...stored, crisis: true });
    await recordIncident(userId, 'JOURNAL', result.crisis);
    return crisisResponse();
  }

  const reflection = stripMarkdown(result.reply);
  if (!reflection) throw aiUnavailable();
  const updated = { ...stored, reflection };
  const updatedAt = await writeIfUnchanged(row, updated);
  if (!updatedAt) throw conflict('Catatan berubah saat AI menulis refleksi. Silakan minta refleksi lagi.');
  return { type: 'REFLECTION' as const, entry: present({ ...row, updatedAt }, updated) };
}

async function computeSummary(userId: string, days: Range) {
  const today = localDate();
  const [rows, dates, relaxRows] = await Promise.all([
    // Twice the window so the preceding period can be compared.
    prisma.moodEntry.findMany({
      where: { userId, entryDate: { gte: toDbDate(addDays(today, -(2 * days - 1))), lte: toDbDate(today) } },
    }),
    prisma.moodEntry.findMany({
      where: { userId, entryDate: { lte: toDbDate(today) } },
      select: { entryDate: true },
      orderBy: { entryDate: 'desc' },
      take: STREAK_LOOKBACK,
    }),
    // One extra day covers the time-zone offset; summarize() filters by local date.
    prisma.relaxSession.findMany({
      where: { userId, createdAt: { gte: new Date(Date.now() - (days + 1) * DAY_MS) } },
      select: { contentEnc: true, createdAt: true },
    }),
  ]);
  const entries: DayMood[] = rows.map((r) => {
    const s = decode(r);
    return { date: fromDbDate(r.entryDate), mood: s.mood, emotions: s.emotions, factors: s.factors, crisis: s.crisis };
  });
  const relax: RelaxRecord[] = relaxRows.map((r) => {
    const s = decryptJson<RelaxContent>(r.contentEnc);
    return { date: localDate(r.createdAt), game: s.game, moodBefore: s.moodBefore, moodAfter: s.moodAfter };
  });
  return {
    ...summarize(entries, today, days, relax),
    streak: currentStreak(
      dates.map((d) => fromDbDate(d.entryDate)),
      today,
    ),
  };
}

export async function summary(userId: string, days: Range) {
  const { crisis: _crisis, ...rest } = await computeSummary(userId, days);
  return rest;
}

/** Whether to gently offer a psychologist (recent crisis flag, low week, or frequent "Sangat buruk"). */
export async function supportNeeded(userId: string) {
  return (await computeSummary(userId, 7)).support;
}

/** Cumulative healthy-habit counts used to unlock pond frogs. */
export async function habitProgress(userId: string) {
  const rows = await prisma.moodEntry.findMany({ where: { userId }, select: { contentEnc: true } });
  let notes = 0;
  let gratitude = 0;
  for (const r of rows) {
    const s = decryptJson<StoredEntry>(r.contentEnc);
    if (s.note) notes++;
    if (s.emotions.includes('bersyukur')) gratitude++;
  }
  return { checkIns: rows.length, notes, gratitude };
}

function trend(current: number | null, previous: number | null) {
  if (current === null || previous === null) return 'belum ada pembanding';
  const diff = Math.round((current - previous) * 10) / 10;
  return diff >= 0.3 ? 'membaik' : diff <= -0.3 ? 'menurun' : 'stabil';
}

/** AI pattern summary built only from server-computed statistics, never from journal text. */
export async function insight(userId: string, days: Range) {
  const s = await computeSummary(userId, days);
  if (s.entryCount < MIN_INSIGHT_ENTRIES) {
    throw badRequest(`Catat suasana hatimu minimal ${MIN_INSIGHT_ENTRIES} hari pada rentang ini agar AI bisa melihat polanya`);
  }
  if (s.crisis) return crisisResponse();
  await requireConsent(userId, 'AI_PROCESSING');

  const facts = {
    rentangHari: s.days,
    jumlahCatatan: s.entryCount,
    rataRataSuasanaHati: s.average,
    rataRataPeriodeSebelumnya: s.previousAverage,
    tren: trend(s.average, s.previousAverage),
    sebaranSuasanaHati: Object.fromEntries(MOOD_LABELS.map((l, i) => [l, s.distribution[i]])),
    emosiTerbanyak: s.emotions.slice(0, 5).map((e) => ({ emosi: label(e.key), kali: e.count })),
    faktor: s.factors.slice(0, 6).map((f) => ({ faktor: label(f.key), kali: f.count, rataRataSuasanaHati: f.average })),
    rataRataPerHari: s.weekdays
      .filter((w) => w.count > 0)
      .map((w) => ({ hari: WEEKDAY_NAMES[w.day], kali: w.count, rataRata: w.average })),
    perluDukungan: s.support,
  };

  let text: string;
  try {
    text = await complete({
      system: MOOD_INSIGHT_PROMPT,
      messages: [{ role: 'user', content: `<ringkasan>${JSON.stringify(facts)}</ringkasan>` }],
      maxTokens: 450,
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.error({ err }, 'Mood insight failed');
    throw aiUnavailable();
  }
  const plain = stripMarkdown(text);
  if (!plain) throw aiUnavailable();
  return { type: 'INSIGHT' as const, text: filterOutput(plain).text };
}
