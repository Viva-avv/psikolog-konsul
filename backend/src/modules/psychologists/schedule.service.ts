import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { audit } from '../../lib/audit';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { toMinutes, type PracticeHours, type TimeOffInput } from './psychologists.schema';
import { assertNoTimeOff, requireOwnProfile } from './psychologists.service';

// Practice hours are entered in WIB (UTC+7, no daylight saving), the zone the whole app displays.
const WIB_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;

type Range = { startAt: Date; endAt: Date };
const overlaps = (a: Range, b: Range) => a.startAt < b.endAt && b.startAt < a.endAt;

/** Expands weekly practice hours into concrete slots starting in [from, to). Pure, so it is unit tested. */
export function slotsFromPracticeHours(hours: PracticeHours, from: Date, to: Date): Range[] {
  const out: Range[] = [];
  const shifted = new Date(from.getTime() + WIB_OFFSET_MS);
  // Midnight WIB of the first day, as a UTC timestamp.
  let midnight = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - WIB_OFFSET_MS;
  const windows = [...hours.windows].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

  for (; midnight < to.getTime(); midnight += DAY_MS) {
    const weekday = new Date(midnight + WIB_OFFSET_MS).getUTCDay();
    for (const w of windows.filter((x) => x.weekday === weekday)) {
      const end = toMinutes(w.end);
      for (let m = toMinutes(w.start); m + hours.sessionMinutes <= end; m += hours.sessionMinutes + hours.breakMinutes) {
        const startAt = new Date(midnight + m * 60_000);
        const slot = { startAt, endAt: new Date(startAt.getTime() + hours.sessionMinutes * 60_000) };
        // Overlapping windows on the same day would produce clashing slots; keep the first.
        if (startAt >= from && startAt < to && !out.some((o) => overlaps(o, slot))) out.push(slot);
      }
    }
  }
  return out;
}

async function requireVerified(userId: string) {
  const profile = await requireOwnProfile(userId);
  if (profile.verificationStatus !== 'VERIFIED') throw forbidden('Jadwal hanya bisa dibuka setelah akun diverifikasi');
  return profile;
}

export async function savePracticeHours(req: Request, userId: string, hours: PracticeHours) {
  const profile = await requireOwnProfile(userId);
  await prisma.psychologistProfile.update({ where: { id: profile.id }, data: { practiceHours: hours as Prisma.InputJsonValue } });
  await audit(req, { action: 'psychologist.practice_hours', entityType: 'PsychologistProfile', entityId: profile.id });
  return hours;
}

/** Opens bookable slots from the practice hours, skipping anything that clashes with slots or time off. */
export async function openSlotsFromPracticeHours(req: Request, userId: string, weeks: number) {
  const profile = await requireVerified(userId);
  const hours = profile.practiceHours as PracticeHours | null;
  if (!hours?.windows.length) throw badRequest('Atur jam praktik mingguan terlebih dahulu');

  const from = new Date();
  const to = new Date(from.getTime() + weeks * 7 * DAY_MS);
  const candidates = slotsFromPracticeHours(hours, from, to);
  const [existing, timeOffs] = await Promise.all([
    prisma.availabilitySlot.findMany({
      where: { psychologistId: profile.id, startAt: { lt: to }, endAt: { gt: from } },
      select: { startAt: true, endAt: true, status: true },
    }),
    prisma.timeOff.findMany({
      where: { psychologistId: profile.id, startAt: { lt: to }, endAt: { gt: from } },
      select: { startAt: true, endAt: true },
    }),
  ]);
  const fresh = candidates.filter(
    (c) =>
      !existing.some((e) => e.startAt.getTime() === c.startAt.getTime() || (e.status !== 'BLOCKED' && overlaps(e, c))) &&
      !timeOffs.some((t) => overlaps(t, c)),
  );

  const { count } = fresh.length
    ? await prisma.availabilitySlot.createMany({
        data: fresh.map((s) => ({ psychologistId: profile.id, ...s })),
        skipDuplicates: true,
      })
    : { count: 0 };
  await audit(req, { action: 'psychologist.open_slots', metadata: { weeks, created: count } });
  return { created: count, skipped: candidates.length - count };
}

export async function reopenSlot(req: Request, userId: string, slotId: string) {
  const profile = await requireVerified(userId);
  const slot = await prisma.availabilitySlot.findFirst({ where: { id: slotId, psychologistId: profile.id } });
  if (!slot) throw notFound('Slot tidak ditemukan');
  if (slot.status !== 'BLOCKED') throw conflict('Hanya slot yang diblokir yang bisa dibuka lagi');
  if (slot.startAt.getTime() <= Date.now()) throw badRequest('Slot sudah lewat');
  await assertNoTimeOff(prisma, profile.id, [slot]);
  const clash = await prisma.availabilitySlot.findFirst({
    where: {
      psychologistId: profile.id,
      id: { not: slot.id },
      status: { not: 'BLOCKED' },
      startAt: { lt: slot.endAt },
      endAt: { gt: slot.startAt },
    },
    select: { id: true },
  });
  if (clash) throw conflict('Slot bertabrakan dengan jadwal lain');

  const { count } = await prisma.availabilitySlot.updateMany({ where: { id: slot.id, status: 'BLOCKED' }, data: { status: 'AVAILABLE' } });
  if (!count) throw conflict('Status slot sudah berubah');
  await audit(req, { action: 'psychologist.reopen_slot', entityType: 'AvailabilitySlot', entityId: slot.id });
}

// ---------- Time off ----------

export async function listTimeOff(userId: string) {
  const profile = await requireOwnProfile(userId);
  return prisma.timeOff.findMany({
    where: { psychologistId: profile.id, endAt: { gt: new Date() } },
    select: { id: true, startAt: true, endAt: true, label: true },
    orderBy: { startAt: 'asc' },
  });
}

/**
 * Blocks a period: open slots inside it are removed so clients cannot book them. Sessions that are already booked
 * are not touched; they are returned as conflicts so the psychologist can reschedule or cancel them.
 */
export async function addTimeOff(req: Request, userId: string, input: TimeOffInput) {
  const profile = await requireOwnProfile(userId);
  const range = { startAt: { lt: input.endAt }, endAt: { gt: input.startAt } };

  const result = await prisma.$transaction(async (tx) => {
    const timeOff = await tx.timeOff.create({
      data: { psychologistId: profile.id, startAt: input.startAt, endAt: input.endAt, label: input.label ?? null },
      select: { id: true, startAt: true, endAt: true, label: true },
    });
    const open = await tx.availabilitySlot.findMany({
      where: { psychologistId: profile.id, status: 'AVAILABLE', ...range },
      select: { id: true, _count: { select: { bookings: true } } },
    });
    const withHistory = open.filter((s) => s._count.bookings > 0).map((s) => s.id);
    const unused = open.filter((s) => s._count.bookings === 0).map((s) => s.id);
    // Conditional on AVAILABLE so a slot booked meanwhile is left alone (and reported below).
    const blocked = await tx.availabilitySlot.updateMany({ where: { id: { in: withHistory }, status: 'AVAILABLE' }, data: { status: 'BLOCKED' } });
    const removed = await tx.availabilitySlot.deleteMany({ where: { id: { in: unused }, status: 'AVAILABLE' } });
    return { timeOff, closedSlots: blocked.count + removed.count };
  });

  const conflicts = await prisma.booking.findMany({
    where: { psychologistId: profile.id, status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] }, slot: range },
    select: { id: true, status: true, slot: { select: { startAt: true, endAt: true } } },
    orderBy: { slot: { startAt: 'asc' } },
  });
  await audit(req, { action: 'psychologist.add_time_off', entityType: 'TimeOff', entityId: result.timeOff.id });
  return {
    ...result,
    conflicts: conflicts.map((b) => ({ bookingId: b.id, status: b.status, startAt: b.slot.startAt, endAt: b.slot.endAt })),
  };
}

export async function removeTimeOff(req: Request, userId: string, id: string) {
  const profile = await requireOwnProfile(userId);
  const { count } = await prisma.timeOff.deleteMany({ where: { id, psychologistId: profile.id } });
  if (!count) throw notFound('Waktu libur tidak ditemukan');
  await audit(req, { action: 'psychologist.remove_time_off', entityType: 'TimeOff', entityId: id });
}
