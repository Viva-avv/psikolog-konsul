import type { Request } from 'express';
import type { Prisma, Role, SessionNote } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { audit } from '../../lib/audit';
import { decrypt, decryptJson, encrypt, encryptJson } from '../../lib/crypto';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { notify, templates } from '../../lib/notifications';
import { assertNoTimeOff, requireOwnProfile } from '../psychologists/psychologists.service';
import { priceBooking } from '../pricing/pricing';
import { getFeeSettings } from '../pricing/pricing.service';
import { isPlusMember } from '../plus/plus.service';
import { hasConsent } from '../consents/consents.service';
import { getOwnSummary, type SummaryContent } from '../ai/assessment/assessment.service';
import {
  BOOKING_MIN_LEAD_MINUTES,
  MAX_PENDING_BOOKINGS_PER_USER,
  NOTE_PROGRESS,
  PAYMENT_HOLD_MINUTES,
  USER_CANCEL_MIN_HOURS,
  sessionWindow,
  type BookingListQuery,
  type CreateBookingInput,
  type NoteInput,
  type RescheduleInput,
} from './bookings.schema';

const bookingInclude = {
  slot: { select: { startAt: true, endAt: true } },
  psychologist: { select: { id: true, userId: true, title: true, user: { select: { fullName: true, email: true } } } },
  // Email is used for content-free notifications only; it is never returned to the other party.
  user: { select: { fullName: true, email: true } },
  payment: { select: { status: true, refundRequired: true } },
  notes: { select: { sharedAt: true } },
} satisfies Prisma.BookingInclude;

type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;
export type Viewer = { id: string; role: Role };

function toView(b: BookingRow, viewerRole: Role) {
  const { opensAt, closesAt } = sessionWindow(b.slot.startAt, b.slot.endAt);
  return {
    id: b.id,
    mode: b.mode,
    service: b.service,
    status: b.status,
    // Amounts as booked; never recalculated from current rates. Psychologists only see their own rate: what the
    // client paid on top (admin fee, or none as a Plus member) is the client's business.
    sessionFee: b.sessionFee,
    ...(viewerRole === 'USER' && { price: b.price, platformFee: b.platformFee, platformFeeWaived: b.platformFeeWaived }),
    durationMinutes: Math.round((b.slot.endAt.getTime() - b.slot.startAt.getTime()) / 60_000),
    startAt: b.slot.startAt,
    endAt: b.slot.endAt,
    sessionOpensAt: opensAt,
    sessionClosesAt: closesAt,
    holdExpiresAt: b.holdExpiresAt,
    acceptedAt: b.acceptedAt,
    rescheduledAt: b.rescheduledAt,
    createdAt: b.createdAt,
    payment: b.payment,
    hasSharedSummary: Boolean(b.sharedSummaryId),
    hasSessionSummary: b.notes.some((n) => n.sharedAt),
    psychologist: { id: b.psychologist.id, fullName: b.psychologist.user.fullName, title: b.psychologist.title },
    // Psychologists only see the client's name (data minimization).
    client: viewerRole === 'PSYCHOLOGIST' ? { id: b.userId, fullName: b.user.fullName } : undefined,
  };
}

/** Returns the booking only if the viewer is its client or psychologist; otherwise 404 to avoid leaking existence. */
export async function findAccessible(viewer: Viewer, id: string) {
  const b = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  const allowed =
    b &&
    ((viewer.role === 'USER' && b.userId === viewer.id) ||
      (viewer.role === 'PSYCHOLOGIST' && b.psychologist.userId === viewer.id));
  if (!allowed) throw notFound('Booking tidak ditemukan');
  return b;
}

export async function expireStaleHolds() {
  const stale = await prisma.booking.findMany({
    where: { status: 'PENDING_PAYMENT', holdExpiresAt: { lt: new Date() } },
    select: { id: true, slotId: true },
    take: 100,
  });
  for (const b of stale) {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.booking.updateMany({
        where: { id: b.id, status: 'PENDING_PAYMENT' },
        data: { status: 'EXPIRED' },
      });
      if (count) {
        await tx.availabilitySlot.updateMany({ where: { id: b.slotId, status: 'HELD' }, data: { status: 'AVAILABLE' } });
        await tx.payment.updateMany({ where: { bookingId: b.id, status: 'PENDING' }, data: { status: 'EXPIRED' } });
      }
    });
  }
  return stale.length;
}

export async function create(req: Request, userId: string, input: CreateBookingInput) {
  await expireStaleHolds();

  const pending = await prisma.booking.count({ where: { userId, status: 'PENDING_PAYMENT' } });
  if (pending >= MAX_PENDING_BOOKINGS_PER_USER) {
    throw conflict('Selesaikan atau batalkan booking yang menunggu pembayaran terlebih dahulu');
  }

  const slot = await prisma.availabilitySlot.findUnique({
    where: { id: input.slotId },
    include: {
      psychologist: {
        select: {
          id: true,
          verificationStatus: true,
          user: { select: { status: true, email: true } },
        },
      },
    },
  });
  if (!slot || slot.psychologist.verificationStatus !== 'VERIFIED' || slot.psychologist.user.status !== 'ACTIVE') {
    throw notFound('Slot tidak ditemukan');
  }
  if (slot.startAt.getTime() < Date.now() + BOOKING_MIN_LEAD_MINUTES * 60_000) {
    throw badRequest(`Booking minimal ${BOOKING_MIN_LEAD_MINUTES} menit sebelum sesi dimulai`);
  }

  const [rate, fee, plus] = await Promise.all([
    prisma.sessionRate.findUnique({ where: { id: input.rateId }, include: { serviceEntry: { select: { status: true } } } }),
    getFeeSettings(),
    isPlusMember(userId),
  ]);
  const price = priceBooking(
    rate && { ...rate, serviceApproved: rate.serviceEntry.status === 'APPROVED' },
    slot,
    fee,
    input.expectedTotal,
    plus,
  );
  const isFree = price.total === 0;

  const booking = await prisma.$transaction(async (tx) => {
    // Conditional update makes slot reservation atomic under concurrent requests.
    const { count } = await tx.availabilitySlot.updateMany({
      where: { id: slot.id, status: 'AVAILABLE' },
      data: { status: isFree ? 'BOOKED' : 'HELD' },
    });
    if (!count) throw conflict('Slot sudah tidak tersedia');
    await grantServiceConsent(tx, userId, slot.psychologist.id);
    return tx.booking.create({
      data: {
        userId,
        psychologistId: slot.psychologist.id,
        slotId: slot.id,
        rateId: rate!.id,
        service: rate!.service,
        mode: rate!.mode,
        // Snapshot: later rate, platform fee or membership changes never affect this booking.
        sessionFee: price.sessionFee,
        platformFee: price.platformFee,
        platformFeeWaived: price.platformFeeWaived,
        price: price.total,
        status: isFree ? 'CONFIRMED' : 'PENDING_PAYMENT',
        holdExpiresAt: isFree ? null : new Date(Date.now() + PAYMENT_HOLD_MINUTES * 60_000),
      },
      include: bookingInclude,
    });
  });

  await audit(req, { action: 'booking.create', entityType: 'Booking', entityId: booking.id });
  if (isFree) void notify(slot.psychologist.user.email, templates.newBooking(slot.startAt));
  return toView(booking, 'USER');
}

// ---------- Counselling consent (informed consent per psychologist) ----------

async function grantServiceConsent(db: Prisma.TransactionClient, userId: string, psychologistId: string) {
  const active = await db.consent.findFirst({
    where: { userId, type: 'COUNSELING_SERVICE', scopeRef: psychologistId, revokedAt: null },
    select: { id: true },
  });
  if (!active) {
    await db.consent.create({
      data: { userId, type: 'COUNSELING_SERVICE', scopeRef: psychologistId, policyVersion: env.POLICY_VERSION },
    });
  }
}

export async function getServiceConsent(clientId: string, psychologistId: string) {
  return prisma.consent.findFirst({
    where: { userId: clientId, type: 'COUNSELING_SERVICE', scopeRef: psychologistId },
    select: { grantedAt: true, revokedAt: true },
    orderBy: { grantedAt: 'desc' },
  });
}

export async function giveServiceConsent(req: Request, bookingId: string) {
  const b = await findAccessible(req.user!, bookingId);
  await prisma.$transaction((tx) => grantServiceConsent(tx, b.userId, b.psychologistId));
  await audit(req, { action: 'consent.grant', entityType: 'Booking', entityId: b.id, metadata: { type: 'COUNSELING_SERVICE' } });
  return getServiceConsent(b.userId, b.psychologistId);
}

/** Withdrawing ends the counselling relationship, so upcoming sessions must be cancelled first. */
export async function withdrawServiceConsent(req: Request, bookingId: string) {
  const b = await findAccessible(req.user!, bookingId);
  const upcoming = await prisma.booking.count({
    where: {
      userId: b.userId,
      psychologistId: b.psychologistId,
      status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
      slot: { endAt: { gt: new Date() } },
    },
  });
  if (upcoming) throw conflict('Batalkan dulu sesi mendatang dengan psikolog ini sebelum mencabut persetujuan layanan');
  await prisma.consent.updateMany({
    where: { userId: b.userId, type: 'COUNSELING_SERVICE', scopeRef: b.psychologistId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await audit(req, { action: 'consent.revoke', entityType: 'Booking', entityId: b.id, metadata: { type: 'COUNSELING_SERVICE' } });
  return getServiceConsent(b.userId, b.psychologistId);
}

function paginate(q: BookingListQuery) {
  return { skip: (q.page - 1) * q.pageSize, take: q.pageSize };
}

function timeFilter(q: BookingListQuery): { where: Prisma.BookingWhereInput; order: 'asc' | 'desc' } {
  const now = new Date();
  if (q.when === 'upcoming') return { where: { slot: { endAt: { gt: now } } }, order: 'asc' };
  if (q.when === 'past') return { where: { slot: { startAt: { lte: now } } }, order: 'desc' };
  return { where: {}, order: 'asc' };
}

export async function listForUser(userId: string, q: BookingListQuery) {
  const where: Prisma.BookingWhereInput = { userId, ...(q.status && { status: q.status }) };
  const [rows, total] = await prisma.$transaction([
    prisma.booking.findMany({ where, include: bookingInclude, orderBy: { slot: { startAt: 'desc' } }, ...paginate(q) }),
    prisma.booking.count({ where }),
  ]);
  return { items: rows.map((b) => toView(b, 'USER')), total, page: q.page, pageSize: q.pageSize };
}

export async function listForPsychologist(userId: string, q: BookingListQuery) {
  const profile = await requireOwnProfile(userId);
  const time = timeFilter(q);
  const where: Prisma.BookingWhereInput = {
    psychologistId: profile.id,
    status: q.status ?? { in: ['CONFIRMED', 'COMPLETED', 'CANCELLED'] },
    ...time.where,
  };
  const [rows, total] = await prisma.$transaction([
    prisma.booking.findMany({ where, include: bookingInclude, orderBy: { slot: { startAt: time.order } }, ...paginate(q) }),
    prisma.booking.count({ where }),
  ]);
  return { items: rows.map((b) => toView(b, 'PSYCHOLOGIST')), total, page: q.page, pageSize: q.pageSize };
}

export async function getForViewer(viewer: Viewer, id: string) {
  const b = await findAccessible(viewer, id);
  return { ...toView(b, viewer.role), serviceConsent: await getServiceConsent(b.userId, b.psychologistId) };
}

export async function cancel(req: Request, id: string) {
  const viewer = req.user!;
  const b = await findAccessible(viewer, id);
  const msUntilStart = b.slot.startAt.getTime() - Date.now();
  const isClient = viewer.role === 'USER';

  if (isClient) {
    // After the psychologist moved the session, the client may cancel (with refund) any time before it starts.
    const canCancel =
      b.status === 'PENDING_PAYMENT' ||
      (b.status === 'CONFIRMED' &&
        (msUntilStart >= USER_CANCEL_MIN_HOURS * 3_600_000 || (b.rescheduledAt !== null && msUntilStart > 0)));
    if (!canCancel) {
      throw badRequest(`Pembatalan hanya bisa dilakukan paling lambat ${USER_CANCEL_MIN_HOURS} jam sebelum sesi`);
    }
  } else if (!['PENDING_PAYMENT', 'CONFIRMED'].includes(b.status) || msUntilStart <= 0) {
    throw badRequest('Booking ini tidak bisa dibatalkan');
  }

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.booking.updateMany({
      where: { id: b.id, status: b.status },
      data: { status: 'CANCELLED', holdExpiresAt: null },
    });
    if (!count) throw conflict('Status booking sudah berubah, muat ulang halaman');
    // Slot is released when the client cancels, blocked when the psychologist cancels.
    await tx.availabilitySlot.update({
      where: { id: b.slotId },
      data: { status: isClient ? 'AVAILABLE' : 'BLOCKED' },
    });
    await tx.payment.updateMany({ where: { bookingId: b.id, status: 'SETTLED' }, data: { refundRequired: true } });
    await tx.payment.updateMany({ where: { bookingId: b.id, status: 'PENDING' }, data: { status: 'FAILED' } });
  });
  await audit(req, { action: 'booking.cancel', entityType: 'Booking', entityId: b.id, metadata: { by: viewer.role } });
  if (!isClient) void notify(b.user.email, templates.bookingCancelledByPsychologist(b.slot.startAt));
  return getForViewer(viewer, id);
}

/** "Terima": the psychologist confirms they will attend. Payment already confirmed the booking itself. */
export async function accept(req: Request, id: string) {
  const b = await findAccessible(req.user!, id);
  if (b.status !== 'CONFIRMED') throw badRequest('Hanya sesi terkonfirmasi yang bisa diterima');
  if (b.slot.endAt.getTime() <= Date.now()) throw badRequest('Sesi sudah berakhir');
  if (!b.acceptedAt) {
    await prisma.booking.updateMany({ where: { id: b.id, acceptedAt: null }, data: { acceptedAt: new Date() } });
    await audit(req, { action: 'booking.accept', entityType: 'Booking', entityId: b.id });
    void notify(b.user.email, templates.bookingAccepted(b.slot.startAt));
  }
  return getForViewer(req.user!, id);
}

/**
 * Moves a confirmed session to one of the psychologist's open slots or to a new time of the same length.
 * Rejected when it would clash with another slot or time off. The old time is blocked, not reopened, because the
 * psychologist may be unavailable then (it can be reopened from the schedule).
 */
export async function reschedule(req: Request, id: string, input: RescheduleInput) {
  const b = await findAccessible(req.user!, id);
  if (b.status !== 'CONFIRMED') throw badRequest('Hanya sesi terkonfirmasi yang bisa dijadwalkan ulang');
  const now = new Date();
  if (b.slot.startAt <= now) throw badRequest('Sesi yang sudah dimulai tidak bisa dijadwalkan ulang');
  const earliest = now.getTime() + BOOKING_MIN_LEAD_MINUTES * 60_000;
  const tooSoon = badRequest(`Waktu baru minimal ${BOOKING_MIN_LEAD_MINUTES} menit dari sekarang`);

  const newStart = await prisma.$transaction(async (tx) => {
    let slotId: string;
    let range: { startAt: Date; endAt: Date };
    if (input.slotId) {
      const target = await tx.availabilitySlot.findFirst({ where: { id: input.slotId, psychologistId: b.psychologistId } });
      if (!target || target.id === b.slotId) throw notFound('Slot tidak ditemukan');
      if (target.startAt.getTime() < earliest) throw tooSoon;
      // The booked price is for this duration, so the new slot must be the same length.
      if (target.endAt.getTime() - target.startAt.getTime() !== b.slot.endAt.getTime() - b.slot.startAt.getTime()) {
        throw badRequest('Durasi slot baru harus sama dengan durasi sesi yang dipesan');
      }
      await assertNoTimeOff(tx, b.psychologistId, [target]);
      const { count } = await tx.availabilitySlot.updateMany({
        where: { id: target.id, status: 'AVAILABLE' },
        data: { status: 'BOOKED' },
      });
      if (!count) throw conflict('Slot sudah tidak tersedia');
      slotId = target.id;
      range = target;
    } else {
      const startAt = input.startAt!;
      if (startAt.getTime() < earliest) throw tooSoon;
      range = { startAt, endAt: new Date(startAt.getTime() + (b.slot.endAt.getTime() - b.slot.startAt.getTime())) };
      await assertNoTimeOff(tx, b.psychologistId, [range]);
      const clash = await tx.availabilitySlot.findFirst({
        where: {
          psychologistId: b.psychologistId,
          id: { not: b.slotId },
          OR: [
            { startAt },
            { status: { not: 'BLOCKED' }, startAt: { lt: range.endAt }, endAt: { gt: startAt } },
          ],
        },
        select: { id: true },
      });
      if (clash) throw conflict('Waktu baru bertabrakan dengan jadwal lain');
      slotId = (await tx.availabilitySlot.create({ data: { psychologistId: b.psychologistId, ...range, status: 'BOOKED' } })).id;
    }

    const moved = await tx.booking.updateMany({
      where: { id: b.id, status: 'CONFIRMED', slotId: b.slotId },
      // Moving implies the psychologist attends the new time; reminders restart; the video room is time-bound.
      data: { slotId, rescheduledAt: now, acceptedAt: now, reminderStage: 0, videoRoomUrl: null },
    });
    if (!moved.count) throw conflict('Status booking sudah berubah, muat ulang halaman');
    await tx.availabilitySlot.update({ where: { id: b.slotId }, data: { status: 'BLOCKED' } });
    return range.startAt;
  });

  await audit(req, { action: 'booking.reschedule', entityType: 'Booking', entityId: b.id });
  void notify(b.user.email, templates.bookingRescheduled(newStart));
  return getForViewer(req.user!, id);
}

export async function complete(req: Request, id: string) {
  const b = await findAccessible(req.user!, id);
  if (b.status !== 'CONFIRMED') throw badRequest('Hanya booking terkonfirmasi yang bisa diselesaikan');
  if (b.slot.startAt.getTime() > Date.now()) throw badRequest('Sesi belum dimulai');

  const { count } = await prisma.booking.updateMany({
    where: { id: b.id, status: 'CONFIRMED' },
    data: { status: 'COMPLETED' },
  });
  if (!count) throw conflict('Status booking sudah berubah');
  await audit(req, { action: 'booking.complete', entityType: 'Booking', entityId: b.id });
  return getForViewer(req.user!, id);
}

async function requireNoteAccess(req: Request, bookingId: string) {
  const b = await findAccessible(req.user!, bookingId);
  if (!['CONFIRMED', 'COMPLETED'].includes(b.status)) throw badRequest('Catatan hanya untuk sesi terkonfirmasi');
  return b;
}

type NoteProgress = (typeof NOTE_PROGRESS)[number];
interface NotePlan {
  progress: NoteProgress | null;
  followUp: string;
}

export const readPlan = (planEnc: string | null): NotePlan =>
  planEnc ? decryptJson<NotePlan>(planEnc) : { progress: null, followUp: '' };

function noteView(note: SessionNote) {
  const plan = readPlan(note.planEnc);
  return {
    content: decrypt(note.contentEnc),
    progress: plan.progress,
    followUp: plan.followUp,
    clientSummary: note.clientSummaryEnc ? decrypt(note.clientSummaryEnc) : '',
    status: note.status,
    finalizedAt: note.finalizedAt,
    sharedAt: note.sharedAt,
    updatedAt: note.updatedAt,
  };
}

const noteKey = (b: { id: string; psychologistId: string }) => ({
  bookingId_psychologistId: { bookingId: b.id, psychologistId: b.psychologistId },
});

export async function getNote(req: Request, bookingId: string) {
  const b = await requireNoteAccess(req, bookingId);
  const note = await prisma.sessionNote.findUnique({ where: noteKey(b) });
  await audit(req, { action: 'note.read', entityType: 'Booking', entityId: b.id });
  return note ? noteView(note) : null;
}

/** Autosaved draft. Internal parts (note, progress, follow-up) lock on finalise; the client summary locks once shared. */
export async function saveNote(req: Request, bookingId: string, input: NoteInput) {
  const b = await requireNoteAccess(req, bookingId);
  const existing = await prisma.sessionNote.findUnique({ where: noteKey(b) });
  const touchesInternal = input.content !== undefined || input.progress !== undefined || input.followUp !== undefined;
  if (existing?.status === 'FINAL' && touchesInternal) throw conflict('Catatan sudah difinalisasi dan tidak bisa diubah');
  if (existing?.sharedAt && input.clientSummary !== undefined) throw conflict('Ringkasan sudah dibagikan ke klien');

  const current = existing ? noteView(existing) : { content: '', progress: null, followUp: '', clientSummary: '' };
  const next = {
    content: input.content ?? current.content,
    plan: { progress: input.progress === undefined ? current.progress : input.progress, followUp: input.followUp ?? current.followUp },
    clientSummary: input.clientSummary ?? current.clientSummary,
  };
  const data = {
    contentEnc: encrypt(next.content),
    planEnc: encryptJson(next.plan),
    clientSummaryEnc: next.clientSummary ? encrypt(next.clientSummary) : null,
  };
  const note = await prisma.sessionNote.upsert({
    where: noteKey(b),
    create: { bookingId: b.id, psychologistId: b.psychologistId, ...data },
    update: data,
  });
  await audit(req, { action: 'note.update', entityType: 'Booking', entityId: b.id });
  return noteView(note);
}

function requireStarted(b: { slot: { startAt: Date } }) {
  if (b.slot.startAt.getTime() > Date.now()) throw badRequest('Tunggu hingga sesi dimulai');
}

export async function finalizeNote(req: Request, bookingId: string) {
  const b = await requireNoteAccess(req, bookingId);
  requireStarted(b);
  const note = await prisma.sessionNote.findUnique({ where: noteKey(b) });
  if (!note || !decrypt(note.contentEnc).trim()) throw badRequest('Tulis catatan internal sebelum finalisasi');
  if (note.status === 'FINAL') return noteView(note);
  const updated = await prisma.sessionNote.update({ where: { id: note.id }, data: { status: 'FINAL', finalizedAt: new Date() } });
  await audit(req, { action: 'note.finalize', entityType: 'Booking', entityId: b.id });
  return noteView(updated);
}

/** Makes the client summary (never the internal note) visible to the client. */
export async function shareSessionSummary(req: Request, bookingId: string) {
  const b = await requireNoteAccess(req, bookingId);
  requireStarted(b);
  const note = await prisma.sessionNote.findUnique({ where: noteKey(b) });
  if (!note?.clientSummaryEnc || !decrypt(note.clientSummaryEnc).trim()) throw badRequest('Tulis ringkasan untuk klien terlebih dahulu');
  if (note.sharedAt) return noteView(note);
  const updated = await prisma.sessionNote.update({ where: { id: note.id }, data: { sharedAt: new Date() } });
  await audit(req, { action: 'note.share_summary', entityType: 'Booking', entityId: b.id });
  void notify(b.user.email, templates.sessionSummaryShared());
  return noteView(updated);
}

/** Client side: only the shared summary, never the internal note or plan. */
export async function getSessionSummaryForClient(req: Request, bookingId: string) {
  const b = await findAccessible(req.user!, bookingId);
  const note = await prisma.sessionNote.findFirst({
    where: { bookingId: b.id, sharedAt: { not: null } },
    select: { clientSummaryEnc: true, sharedAt: true },
  });
  if (!note?.clientSummaryEnc) throw notFound('Belum ada ringkasan sesi dari psikolog');
  return { content: decrypt(note.clientSummaryEnc), sharedAt: note.sharedAt };
}

// ---------- Pre-assessment sharing (explicit, per-booking consent) ----------

export async function shareSummary(req: Request, bookingId: string, summaryId: string) {
  const viewer = req.user!;
  const b = await findAccessible(viewer, bookingId);
  if (!['PENDING_PAYMENT', 'CONFIRMED'].includes(b.status)) throw badRequest('Booking ini tidak aktif');
  await getOwnSummary(viewer.id, summaryId);

  await prisma.$transaction([
    prisma.consent.updateMany({
      where: { userId: viewer.id, type: 'SHARE_ASSESSMENT', scopeRef: b.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.consent.create({
      data: { userId: viewer.id, type: 'SHARE_ASSESSMENT', scopeRef: b.id, policyVersion: env.POLICY_VERSION },
    }),
    prisma.booking.update({ where: { id: b.id }, data: { sharedSummaryId: summaryId } }),
  ]);
  await audit(req, { action: 'summary.share', entityType: 'Booking', entityId: b.id });
  return getForViewer(viewer, bookingId);
}

export async function unshareSummary(req: Request, bookingId: string) {
  const viewer = req.user!;
  const b = await findAccessible(viewer, bookingId);
  await prisma.$transaction([
    prisma.consent.updateMany({
      where: { userId: viewer.id, type: 'SHARE_ASSESSMENT', scopeRef: b.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.booking.update({ where: { id: b.id }, data: { sharedSummaryId: null } }),
  ]);
  await audit(req, { action: 'summary.unshare', entityType: 'Booking', entityId: b.id });
  return getForViewer(viewer, bookingId);
}

export async function getSharedSummary(req: Request, bookingId: string) {
  const viewer = req.user!;
  const b = await findAccessible(viewer, bookingId);
  const notShared = notFound('Klien tidak membagikan ringkasan pra-asesmen');
  if (!b.sharedSummaryId || !(await hasConsent(b.userId, 'SHARE_ASSESSMENT', b.id))) throw notShared;
  if (viewer.role === 'PSYCHOLOGIST' && !['CONFIRMED', 'COMPLETED'].includes(b.status)) throw notShared;

  const row = await prisma.assessmentSummary.findUnique({ where: { id: b.sharedSummaryId } });
  if (!row) throw notShared;
  if (viewer.role === 'PSYCHOLOGIST') {
    await audit(req, { action: 'summary.read', entityType: 'AssessmentSummary', entityId: row.id });
  }
  return { id: row.id, createdAt: row.createdAt, ...decryptJson<SummaryContent>(row.contentEnc) };
}
