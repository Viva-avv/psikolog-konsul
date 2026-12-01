import type { Request } from 'express';
import type { GratitudeNote } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { decryptJson, encryptJson } from '../../lib/crypto';
import { audit } from '../../lib/audit';
import { AppError, badRequest, notFound } from '../../lib/errors';
import { requireConsent } from '../consents/consents.service';
import { CRISIS_RESOURCES, keywordCheck, recordIncident } from '../ai/crisis/detector';
import { sanitizeInput } from '../ai/guard';
import { rewardHabits } from '../games/rewards';
import { localDate } from '../mood/mood.stats';
import { isPlusMember } from '../plus/plus.service';
import {
  effectiveDecor,
  JAR_BASE,
  JAR_TOP,
  needsPlus,
  readDecor,
  type JarDecor,
  type NoteInput,
  type PaperColor,
  type PaperShape,
} from './gratitude.schema';

/** Encrypted at rest in GratitudeNote.contentEnc. */
interface StoredNote {
  text: string;
  shape: PaperShape;
  color: PaperColor;
}

const decode = (row: GratitudeNote) => decryptJson<StoredNote>(row.contentEnc);
const oldestFirst = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];
const newestFirst = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

/** What the jar shows: the paper, never the text, which is only sent when the user opens a note. */
const paper = (row: GratitudeNote, s: StoredNote, position: number) => ({
  id: row.id,
  position,
  shape: s.shape,
  color: s.color,
  createdAt: row.createdAt,
});

const opened = (row: GratitudeNote, s: StoredNote) => ({
  id: row.id,
  text: s.text,
  shape: s.shape,
  color: s.color,
  createdAt: row.createdAt,
});

/**
 * The papers to draw: the oldest at the bottom plus the newest on top, each with its position in the jar, and the
 * jar's look. Every note stays readable whether or not the user has Plus; only the decoration depends on it.
 */
export async function getJar(userId: string) {
  const [total, base, decorRow, plus] = await Promise.all([
    prisma.gratitudeNote.count({ where: { userId } }),
    prisma.gratitudeNote.findMany({ where: { userId }, orderBy: oldestFirst, take: JAR_BASE }),
    prisma.gratitudeJarDecor.findUnique({ where: { userId } }),
    isPlusMember(userId),
  ]);
  const recent =
    total > JAR_BASE
      ? await prisma.gratitudeNote.findMany({
          where: { userId },
          orderBy: newestFirst,
          take: Math.min(JAR_TOP, total - JAR_BASE),
        })
      : [];
  const notes = [
    ...base.map((row, i) => paper(row, decode(row), i)),
    ...recent.reverse().map((row, i, list) => paper(row, decode(row), total - list.length + i)),
  ];
  return { total, notes, decor: effectiveDecor(readDecor(decorRow), plus), plus };
}

/** "Hias toples". Plus-only choices need an active membership; the free look can always be chosen. */
export async function saveDecor(userId: string, decor: JarDecor) {
  const plus = await isPlusMember(userId);
  if (!plus && needsPlus(decor)) {
    throw new AppError(
      403,
      'PLUS_REQUIRED',
      'Pilihan berlabel Plus bisa dipakai dengan Ruang Pulih Plus. Menulis dan membaca kenangan tetap gratis.',
    );
  }
  await prisma.gratitudeJarDecor.upsert({ where: { userId }, create: { userId, ...decor }, update: decor });
  return { decor, plus };
}

export async function createNote(req: Request, userId: string, input: NoteInput) {
  await requireConsent(userId, 'STORE_JOURNAL');
  const text = sanitizeInput(input.text);
  if (!text) throw badRequest('Tulis satu hal kecil dulu, ya');

  // Deterministic keyword layer only: there is no AI feature here that would need the classifier.
  const risk = keywordCheck(text);
  const stored: StoredNote = { text, shape: input.shape, color: input.color };
  const row = await prisma.gratitudeNote.create({ data: { userId, contentEnc: encryptJson(stored) } });
  if (risk.isCrisis) await recordIncident(userId, 'JOURNAL', risk);
  await audit(req, { action: 'gratitude.create', entityType: 'GratitudeNote', entityId: row.id });

  const [total, seedsEarned] = await Promise.all([
    prisma.gratitudeNote.count({ where: { userId } }),
    rewardHabits(userId, ['journal']),
  ]);
  return {
    note: paper(row, stored, total - 1),
    seedsEarned,
    ...(risk.isCrisis && { crisis: CRISIS_RESOURCES }),
  };
}

export async function getNote(userId: string, id: string) {
  const row = await prisma.gratitudeNote.findFirst({ where: { id, userId } });
  if (!row) throw notFound('Kenangan tidak ditemukan');
  return opened(row, decode(row));
}

/** "Ambil satu kenangan": a random note, preferably from an earlier day and not the one just shown. */
export async function randomNote(userId: string, exclude?: string) {
  const rows = await prisma.gratitudeNote.findMany({ where: { userId }, select: { id: true, createdAt: true } });
  if (!rows.length) throw notFound('Toples masih kosong');
  const today = localDate();
  const others = rows.filter((r) => r.id !== exclude);
  const earlier = others.filter((r) => localDate(r.createdAt) < today);
  const pool = earlier.length ? earlier : others.length ? others : rows;
  return getNote(userId, pool[Math.floor(Math.random() * pool.length)].id);
}

export async function deleteNote(req: Request, userId: string, id: string) {
  const { count } = await prisma.gratitudeNote.deleteMany({ where: { id, userId } });
  if (!count) throw notFound('Kenangan tidak ditemukan');
  await audit(req, { action: 'gratitude.delete', entityType: 'GratitudeNote', entityId: id });
}
