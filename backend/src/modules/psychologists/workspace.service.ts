import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { audit } from '../../lib/audit';
import { decrypt, encrypt } from '../../lib/crypto';
import { notFound } from '../../lib/errors';
import { hasConsent } from '../consents/consents.service';
import { localDate, addDays } from '../mood/mood.stats';
import { readPlan } from '../bookings/bookings.service';
import { sessionWindow } from '../bookings/bookings.schema';
import { requireOwnProfile } from './psychologists.service';

/*
 * The psychologist's workspace: "who is my next client and what should I prepare?". Every read of client data is
 * written to the audit log (actions listed in CLIENT_DATA_ACTIONS) and shown back to the psychologist.
 */

const HANDLED = ['CONFIRMED', 'COMPLETED'] as const;
const NOTE_BACKLOG_DAYS = 30;

const agendaInclude = {
  slot: { select: { startAt: true, endAt: true } },
  user: { select: { fullName: true } },
  notes: { select: { status: true, sharedAt: true } },
} satisfies Prisma.BookingInclude;
type AgendaRow = Prisma.BookingGetPayload<{ include: typeof agendaInclude }>;

function agendaItem(b: AgendaRow) {
  const { opensAt, closesAt } = sessionWindow(b.slot.startAt, b.slot.endAt);
  return {
    id: b.id,
    startAt: b.slot.startAt,
    endAt: b.slot.endAt,
    sessionOpensAt: opensAt,
    sessionClosesAt: closesAt,
    mode: b.mode,
    status: b.status,
    acceptedAt: b.acceptedAt,
    rescheduledAt: b.rescheduledAt,
    client: { id: b.userId, fullName: b.user.fullName },
    noteStatus: b.notes[0]?.status ?? null,
  };
}

/** Start/end of the current calendar day in Asia/Jakarta. */
function wibToday(now: Date) {
  const day = localDate(now);
  return { start: new Date(`${day}T00:00:00+07:00`), end: new Date(`${addDays(day, 1)}T00:00:00+07:00`) };
}

async function activeServiceConsent(clientId: string, psychologistId: string) {
  return prisma.consent.findFirst({
    where: { userId: clientId, type: 'COUNSELING_SERVICE', scopeRef: psychologistId, revokedAt: null },
    select: { grantedAt: true },
  });
}

/** What to prepare before a session: consent, agreed goals, last session's follow-up, shared pre-assessment. */
async function preparation(b: AgendaRow) {
  const [consent, record, previous, earlierSessions, summaryShared] = await Promise.all([
    activeServiceConsent(b.userId, b.psychologistId),
    prisma.clientRecord.findUnique({ where: { psychologistId_clientId: { psychologistId: b.psychologistId, clientId: b.userId } } }),
    prisma.sessionNote.findFirst({
      where: {
        psychologistId: b.psychologistId,
        booking: { userId: b.userId, id: { not: b.id }, slot: { startAt: { lt: b.slot.startAt } } },
      },
      orderBy: { booking: { slot: { startAt: 'desc' } } },
      select: { planEnc: true, status: true, booking: { select: { slot: { select: { startAt: true } } } } },
    }),
    prisma.booking.count({
      where: { psychologistId: b.psychologistId, userId: b.userId, status: { in: [...HANDLED] }, slot: { startAt: { lt: b.slot.startAt } } },
    }),
    b.sharedSummaryId ? hasConsent(b.userId, 'SHARE_ASSESSMENT', b.id) : Promise.resolve(false),
  ]);
  const plan = previous ? readPlan(previous.planEnc) : null;
  return {
    sessionNumber: earlierSessions + 1,
    serviceConsent: consent,
    goals: record ? decrypt(record.goalsEnc) || null : null,
    previous: previous
      ? { startAt: previous.booking.slot.startAt, noteStatus: previous.status, progress: plan!.progress, followUp: plan!.followUp }
      : null,
    hasSharedSummary: summaryShared,
  };
}

export async function getAgenda(req: Request, userId: string) {
  const profile = await requireOwnProfile(userId);
  const now = new Date();
  const today = wibToday(now);
  const mine = { psychologistId: profile.id };

  const [todays, next, awaitingAcceptance, notesToFinish, timeOffs] = await Promise.all([
    prisma.booking.findMany({
      where: { ...mine, status: { in: [...HANDLED] }, slot: { startAt: { gte: today.start, lt: today.end } } },
      include: agendaInclude,
      orderBy: { slot: { startAt: 'asc' } },
    }),
    // The ongoing or next confirmed session.
    prisma.booking.findFirst({
      where: { ...mine, status: 'CONFIRMED', slot: { endAt: { gt: now } } },
      include: agendaInclude,
      orderBy: { slot: { startAt: 'asc' } },
    }),
    prisma.booking.findMany({
      where: { ...mine, status: 'CONFIRMED', acceptedAt: null, slot: { startAt: { gt: now } } },
      include: agendaInclude,
      orderBy: { slot: { startAt: 'asc' } },
      take: 20,
    }),
    prisma.booking.findMany({
      where: {
        ...mine,
        status: { in: [...HANDLED] },
        slot: { startAt: { lte: now, gte: new Date(now.getTime() - NOTE_BACKLOG_DAYS * 86_400_000) } },
        OR: [{ notes: { none: {} } }, { notes: { some: { status: 'DRAFT' } } }],
      },
      include: agendaInclude,
      orderBy: { slot: { startAt: 'desc' } },
      take: 20,
    }),
    prisma.timeOff.findMany({ where: { ...mine, endAt: { gt: now } }, select: { startAt: true, endAt: true } }),
  ]);

  const timeOffConflicts = timeOffs.length
    ? await prisma.booking.findMany({
        where: {
          ...mine,
          status: 'CONFIRMED',
          OR: timeOffs.map((t) => ({ slot: { startAt: { lt: t.endAt }, endAt: { gt: t.startAt } } })),
        },
        include: agendaInclude,
        orderBy: { slot: { startAt: 'asc' } },
      })
    : [];

  await audit(req, { action: 'client.agenda_view' });
  const prep = next ? await preparation(next) : null;
  if (next) await audit(req, { action: 'client.prep_view', entityType: 'Booking', entityId: next.id });

  return {
    now,
    today: todays.map(agendaItem),
    next: next ? { ...agendaItem(next), prep } : null,
    awaitingAcceptance: awaitingAcceptance.map(agendaItem),
    notesToFinish: notesToFinish.map(agendaItem),
    timeOffConflicts: timeOffConflicts.map(agendaItem),
  };
}

// ---------- Klien saya ----------

/** Only clients with a confirmed or completed session with this psychologist ("handled") are visible. */
export async function listClients(req: Request, userId: string) {
  const profile = await requireOwnProfile(userId);
  const now = new Date();
  const bookings = await prisma.booking.findMany({
    where: { psychologistId: profile.id, status: { in: [...HANDLED] } },
    select: { userId: true, status: true, user: { select: { fullName: true } }, slot: { select: { startAt: true } } },
    orderBy: { slot: { startAt: 'asc' } },
  });

  const clients = new Map<string, { id: string; fullName: string; sessions: number; lastSessionAt: Date | null; nextSessionAt: Date | null }>();
  for (const b of bookings) {
    const c = clients.get(b.userId) ?? { id: b.userId, fullName: b.user.fullName, sessions: 0, lastSessionAt: null, nextSessionAt: null };
    if (b.slot.startAt <= now) {
      c.sessions += 1;
      c.lastSessionAt = b.slot.startAt;
    } else if (b.status === 'CONFIRMED' && !c.nextSessionAt) {
      c.nextSessionAt = b.slot.startAt;
    }
    clients.set(b.userId, c);
  }
  const ids = [...clients.keys()];
  const [consents, records] = await Promise.all([
    prisma.consent.findMany({
      where: { userId: { in: ids }, type: 'COUNSELING_SERVICE', scopeRef: profile.id, revokedAt: null },
      select: { userId: true },
    }),
    prisma.clientRecord.findMany({ where: { psychologistId: profile.id, clientId: { in: ids } }, select: { clientId: true, goalsEnc: true } }),
  ]);
  const consented = new Set(consents.map((c) => c.userId));
  const withGoals = new Set(records.filter((r) => decrypt(r.goalsEnc).trim()).map((r) => r.clientId));

  await audit(req, { action: 'client.list' });
  return [...clients.values()]
    .map((c) => ({ ...c, serviceConsent: consented.has(c.id), hasGoals: withGoals.has(c.id) }))
    .sort((a, b) => {
      // Upcoming clients first (soonest), then the most recently seen.
      if (a.nextSessionAt && b.nextSessionAt) return a.nextSessionAt.getTime() - b.nextSessionAt.getTime();
      if (a.nextSessionAt || b.nextSessionAt) return a.nextSessionAt ? -1 : 1;
      return (b.lastSessionAt?.getTime() ?? 0) - (a.lastSessionAt?.getTime() ?? 0);
    });
}

async function requireHandledClient(psychologistId: string, clientId: string) {
  const handled = await prisma.booking.count({ where: { psychologistId, userId: clientId, status: { in: [...HANDLED] } } });
  // Same 404 for "not your client" and "does not exist".
  if (!handled) throw notFound('Klien tidak ditemukan');
}

export async function getClient(req: Request, userId: string, clientId: string) {
  const profile = await requireOwnProfile(userId);
  await requireHandledClient(profile.id, clientId);

  const [user, consent, record, bookings] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: clientId }, select: { fullName: true, status: true } }),
    prisma.consent.findFirst({
      where: { userId: clientId, type: 'COUNSELING_SERVICE', scopeRef: profile.id },
      select: { grantedAt: true, revokedAt: true },
      orderBy: { grantedAt: 'desc' },
    }),
    prisma.clientRecord.findUnique({ where: { psychologistId_clientId: { psychologistId: profile.id, clientId } } }),
    // Only sessions with this psychologist: other psychologists' records are never visible.
    prisma.booking.findMany({
      where: { psychologistId: profile.id, userId: clientId, status: { in: [...HANDLED, 'CANCELLED'] } },
      include: { slot: { select: { startAt: true, endAt: true } }, notes: true },
      orderBy: { slot: { startAt: 'desc' } },
    }),
  ]);
  await audit(req, { action: 'client.view', entityType: 'User', entityId: clientId });

  return {
    id: clientId,
    fullName: user.fullName,
    accountDeleted: user.status === 'DELETED',
    serviceConsent: consent,
    goals: record ? decrypt(record.goalsEnc) : '',
    goalsUpdatedAt: record?.updatedAt ?? null,
    sessions: bookings.map((b) => {
      const note = b.notes[0];
      const plan = note ? readPlan(note.planEnc) : null;
      return {
        id: b.id,
        startAt: b.slot.startAt,
        endAt: b.slot.endAt,
        mode: b.mode,
        status: b.status,
        acceptedAt: b.acceptedAt,
        hasSharedSummary: Boolean(b.sharedSummaryId),
        note: note
          ? { status: note.status, sharedAt: note.sharedAt, progress: plan!.progress, followUp: plan!.followUp }
          : null,
      };
    }),
  };
}

export async function saveGoals(req: Request, userId: string, clientId: string, goals: string) {
  const profile = await requireOwnProfile(userId);
  await requireHandledClient(profile.id, clientId);
  const record = await prisma.clientRecord.upsert({
    where: { psychologistId_clientId: { psychologistId: profile.id, clientId } },
    create: { psychologistId: profile.id, clientId, goalsEnc: encrypt(goals) },
    update: { goalsEnc: encrypt(goals) },
  });
  await audit(req, { action: 'client.update_goals', entityType: 'User', entityId: clientId });
  return { goals, goalsUpdatedAt: record.updatedAt };
}

// ---------- Access log ----------

export const CLIENT_DATA_ACTIONS = [
  'client.agenda_view',
  'client.prep_view',
  'client.list',
  'client.view',
  'client.update_goals',
  'note.read',
  'note.update',
  'note.finalize',
  'note.share_summary',
  'summary.read',
  'chat.history',
  'video.join',
  'booking.accept',
  'booking.reschedule',
  'booking.cancel',
  'booking.complete',
] as const;

/** The psychologist's own trail of client-data access, with the client's name resolved for each entry. */
export async function listAccessLog(userId: string, q: { page: number; pageSize: number }) {
  const where: Prisma.AuditLogWhereInput = { actorId: userId, action: { in: [...CLIENT_DATA_ACTIONS] } };
  const [rows, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      select: { id: true, action: true, entityType: true, entityId: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.auditLog.count({ where }),
  ]);

  const ids = (type: string) => [...new Set(rows.filter((r) => r.entityType === type && r.entityId).map((r) => r.entityId!))];
  const [bookings, users, summaries] = await Promise.all([
    prisma.booking.findMany({ where: { id: { in: ids('Booking') } }, select: { id: true, user: { select: { fullName: true } } } }),
    prisma.user.findMany({ where: { id: { in: ids('User') } }, select: { id: true, fullName: true } }),
    prisma.assessmentSummary.findMany({ where: { id: { in: ids('AssessmentSummary') } }, select: { id: true, user: { select: { fullName: true } } } }),
  ]);
  const names = new Map<string, string>([
    ...bookings.map((b) => [b.id, b.user.fullName] as const),
    ...users.map((u) => [u.id, u.fullName] as const),
    ...summaries.map((s) => [s.id, s.user.fullName] as const),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      action: r.action,
      createdAt: r.createdAt,
      clientName: r.entityId ? names.get(r.entityId) ?? null : null,
      bookingId: r.entityType === 'Booking' ? r.entityId : null,
    })),
    total,
    page: q.page,
    pageSize: q.pageSize,
  };
}
