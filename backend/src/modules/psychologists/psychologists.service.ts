import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../../lib/prisma';
import { decrypt, encrypt } from '../../lib/crypto';
import { audit } from '../../lib/audit';
import { saveFile } from '../../lib/storage';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { BOOKING_MIN_LEAD_MINUTES } from '../bookings/bookings.schema';
import { quote, type FeeSettings } from '../pricing/pricing';
import { getFeeSettings } from '../pricing/pricing.service';
import type { CreateSlotsInput, DocumentInput, PracticeHours, ProfileInput } from './psychologists.schema';
import { documentTypesFor, serviceChecklist } from './verification';
import { applicantFacts, recomputeStatus } from './verification.service';

const MAX_SLOT_RANGE_DAYS = 31;

export const publicSelect = {
  id: true,
  title: true,
  bio: true,
  yearsExperience: true,
  user: { select: { fullName: true } },
  specializations: { select: { specialization: { select: { id: true, slug: true, name: true } } } },
  // Only approved services are offered (a requested one is not a label until its licences are checked), each with
  // its active rates.
  services: {
    where: { status: 'APPROVED' },
    select: {
      type: true,
      rates: {
        where: { active: true },
        select: { id: true, mode: true, durationMinutes: true, price: true },
        orderBy: [{ durationMinutes: 'asc' }, { mode: 'asc' }],
      },
    },
    orderBy: { type: 'asc' },
  },
} satisfies Prisma.PsychologistProfileSelect;

type PublicRow = Prisma.PsychologistProfileGetPayload<{ select: typeof publicSelect }>;

/** Rates carry the full client price (rate + platform fee) so the total is known before booking. */
export const toPublic = ({ user, specializations, services, ...rest }: PublicRow, fee: FeeSettings) => {
  const rates = services.flatMap((s) =>
    s.rates.map(({ price, ...r }) => ({ ...r, service: s.type, ...quote(price, fee) })),
  );
  return {
    ...rest,
    fullName: user.fullName,
    specializations: specializations.map((s) => s.specialization),
    services: services.map((s) => s.type),
    rates,
    fromPrice: rates.length ? Math.min(...rates.map((r) => r.total)) : null,
  };
};

/** Listed only when bookable: verified, active, and at least one active rate for an approved service. */
export const visibleWhere = {
  verificationStatus: 'VERIFIED',
  user: { status: 'ACTIVE' },
  services: { some: { status: 'APPROVED', rates: { some: { active: true } } } },
} satisfies Prisma.PsychologistProfileWhereInput;

function resolveRange(from?: Date, to?: Date) {
  const start = from ?? new Date();
  const end = to ?? new Date(start.getTime() + 14 * 86_400_000);
  if (end <= start) throw badRequest('Rentang tanggal tidak valid');
  if (end.getTime() - start.getTime() > MAX_SLOT_RANGE_DAYS * 86_400_000) {
    throw badRequest(`Rentang tanggal maksimal ${MAX_SLOT_RANGE_DAYS} hari`);
  }
  return { start, end };
}

// ---------- Public ----------

export function listSpecializations() {
  return prisma.specialization.findMany({ orderBy: { name: 'asc' } });
}

export async function listPublic(q: { specialization?: string; page: number; pageSize: number }) {
  const where: Prisma.PsychologistProfileWhereInput = {
    ...visibleWhere,
    ...(q.specialization && { specializations: { some: { specialization: { slug: q.specialization } } } }),
  };
  const [rows, total, fee] = await Promise.all([
    prisma.psychologistProfile.findMany({
      where,
      select: publicSelect,
      orderBy: { yearsExperience: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.psychologistProfile.count({ where }),
    getFeeSettings(),
  ]);
  return { items: rows.map((r) => toPublic(r, fee)), total, page: q.page, pageSize: q.pageSize };
}

export async function getPublic(id: string) {
  const [row, fee] = await Promise.all([
    prisma.psychologistProfile.findFirst({ where: { id, ...visibleWhere }, select: publicSelect }),
    getFeeSettings(),
  ]);
  if (!row) throw notFound('Psikolog tidak ditemukan');
  return toPublic(row, fee);
}

export async function listAvailableSlots(psychologistId: string, from?: Date, to?: Date) {
  await getPublic(psychologistId);
  const { start, end } = resolveRange(from, to);
  const earliest = new Date(Date.now() + BOOKING_MIN_LEAD_MINUTES * 60_000);
  return prisma.availabilitySlot.findMany({
    where: {
      psychologistId,
      status: 'AVAILABLE',
      startAt: { gte: start > earliest ? start : earliest, lt: end },
    },
    select: { id: true, startAt: true, endAt: true },
    orderBy: { startAt: 'asc' },
  });
}

// ---------- Psychologist (self) ----------

export async function requireOwnProfile(userId: string) {
  const profile = await prisma.psychologistProfile.findUnique({ where: { userId } });
  if (!profile) throw notFound('Profil psikolog tidak ditemukan');
  return profile;
}

export async function getOwnProfile(userId: string) {
  const profile = await prisma.psychologistProfile.findUnique({
    where: { userId },
    select: {
      ...publicSelect,
      verificationStatus: true,
      verifiedAt: true,
      practiceHours: true,
      identityCheckedAt: true,
    },
  });
  if (!profile) throw notFound('Profil psikolog tidak ditemukan');
  const { verificationStatus, verifiedAt, practiceHours, identityCheckedAt, ...rest } = profile;
  const [requested, facts, fee] = await Promise.all([
    prisma.psychologistService.findMany({
      where: { psychologistId: profile.id },
      include: { _count: { select: { rates: { where: { active: true } } } } },
      orderBy: { type: 'asc' },
    }),
    applicantFacts(prisma, profile.id),
    getFeeSettings(),
  ]);
  return {
    ...toPublic(rest, fee),
    verificationStatus,
    verifiedAt,
    identityChecked: Boolean(identityCheckedAt),
    practiceHours: practiceHours as PracticeHours | null,
    // What the applicant still needs, per requested service (same rules the admin is bound by).
    requestedServices: requested.map((s) => ({
      type: s.type,
      status: s.status,
      reviewNote: s.reviewNote,
      reviewedAt: s.reviewedAt,
      activeRates: s._count.rates,
      checklist: serviceChecklist(s.type, facts),
    })),
  };
}

export async function updateOwnProfile(req: Request, userId: string, input: ProfileInput) {
  const profile = await requireOwnProfile(userId);
  const specIds = [...new Set(input.specializationIds)];
  if (specIds.length) {
    const found = await prisma.specialization.count({ where: { id: { in: specIds } } });
    if (found !== specIds.length) throw badRequest('Spesialisasi tidak valid');
  }

  await prisma.$transaction([
    prisma.psychologistProfile.update({
      where: { id: profile.id },
      data: {
        title: input.title || null,
        bio: input.bio || null,
        yearsExperience: input.yearsExperience,
      },
    }),
    prisma.psychologistSpecialization.deleteMany({ where: { psychologistId: profile.id } }),
    prisma.psychologistSpecialization.createMany({
      data: specIds.map((specializationId) => ({ psychologistId: profile.id, specializationId })),
    }),
  ]);
  await audit(req, { action: 'psychologist.update_profile', entityType: 'PsychologistProfile', entityId: profile.id });
  return getOwnProfile(userId);
}

export async function uploadDocument(
  req: Request,
  userId: string,
  input: DocumentInput,
  file: { buffer: Buffer; ext: 'pdf' | 'png' | 'jpg'; mime: string },
) {
  const profile = await requireOwnProfile(userId);
  const fileKey = await saveFile(file.buffer, file.ext);

  const doc = await prisma.$transaction(async (tx) => {
    const created = await tx.verificationDocument.create({
      data: {
        psychologistId: profile.id,
        type: input.type,
        numberEnc: encrypt(input.number),
        holderName: input.holderName,
        issuer: input.issuer,
        practicePlace: input.practicePlace ?? null,
        fileKey,
        mimeType: file.mime,
        expiresAt: input.expiresAt,
      },
    });
    // A new licence reopens services that were rejected for lacking it.
    const reopen = (['NON_CLINICAL', 'CLINICAL'] as const).filter((t) => documentTypesFor(t).includes(input.type));
    await tx.psychologistService.updateMany({
      where: { psychologistId: profile.id, status: 'REJECTED', type: { in: reopen } },
      data: { status: 'PENDING' },
    });
    await recomputeStatus(tx, profile.id);
    return created;
  });

  await audit(req, {
    action: 'psychologist.upload_document',
    entityType: 'VerificationDocument',
    entityId: doc.id,
    metadata: { type: doc.type },
  });
  return { id: doc.id, type: doc.type, status: doc.status, createdAt: doc.createdAt };
}

export async function listOwnDocuments(userId: string) {
  const profile = await requireOwnProfile(userId);
  const docs = await prisma.verificationDocument.findMany({
    where: { psychologistId: profile.id },
    orderBy: { createdAt: 'desc' },
  });
  return docs.map((d) => ({
    id: d.id,
    type: d.type,
    number: decrypt(d.numberEnc),
    holderName: d.holderName,
    issuer: d.issuer,
    practicePlace: d.practicePlace,
    expiresAt: d.expiresAt,
    status: d.status,
    reviewNote: d.reviewNote,
    createdAt: d.createdAt,
  }));
}

export async function listOwnSlots(userId: string, from?: Date, to?: Date) {
  const profile = await requireOwnProfile(userId);
  const { start, end } = resolveRange(from, to);
  const slots = await prisma.availabilitySlot.findMany({
    where: { psychologistId: profile.id, startAt: { gte: start, lt: end } },
    select: {
      id: true,
      startAt: true,
      endAt: true,
      status: true,
      // Booking id only (no client data) so a booked slot can link to its session page.
      bookings: { where: { status: { in: ['PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED'] } }, select: { id: true }, take: 1 },
    },
    orderBy: { startAt: 'asc' },
  });
  return slots.map(({ bookings, ...s }) => ({ ...s, bookingId: bookings[0]?.id ?? null }));
}

/** Throws when [startAt, endAt) touches a time-off block. */
export async function assertNoTimeOff(
  db: Prisma.TransactionClient,
  psychologistId: string,
  ranges: Array<{ startAt: Date; endAt: Date }>,
) {
  if (!ranges.length) return;
  const clash = await db.timeOff.findFirst({
    where: { psychologistId, OR: ranges.map((r) => ({ startAt: { lt: r.endAt }, endAt: { gt: r.startAt } })) },
    select: { id: true },
  });
  if (clash) throw conflict('Waktu tersebut berada di dalam waktu libur Anda');
}

export async function createSlots(req: Request, userId: string, input: CreateSlotsInput) {
  const profile = await requireOwnProfile(userId);
  if (profile.verificationStatus !== 'VERIFIED') {
    throw forbidden('Jadwal hanya bisa dibuat setelah akun diverifikasi');
  }

  const now = Date.now();
  const slots = [...input.slots].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  for (let i = 0; i < slots.length; i++) {
    if (slots[i].startAt.getTime() <= now) throw badRequest('Slot harus di masa depan');
    if (i > 0 && slots[i].startAt < slots[i - 1].endAt) throw badRequest('Slot yang diajukan saling tumpang tindih');
  }

  const overlap = await prisma.availabilitySlot.findFirst({
    where: {
      psychologistId: profile.id,
      status: { not: 'BLOCKED' },
      OR: slots.map((s) => ({ startAt: { lt: s.endAt }, endAt: { gt: s.startAt } })),
    },
    select: { startAt: true },
  });
  if (overlap) throw conflict('Sebagian slot bertabrakan dengan jadwal yang sudah ada');
  await assertNoTimeOff(prisma, profile.id, slots);

  const { count } = await prisma.availabilitySlot.createMany({
    data: slots.map((s) => ({ psychologistId: profile.id, startAt: s.startAt, endAt: s.endAt })),
  });
  await audit(req, { action: 'psychologist.create_slots', metadata: { count } });
  return { created: count };
}

export async function removeSlot(req: Request, userId: string, slotId: string) {
  const profile = await requireOwnProfile(userId);
  const slot = await prisma.availabilitySlot.findFirst({
    where: { id: slotId, psychologistId: profile.id },
    include: { _count: { select: { bookings: true } } },
  });
  if (!slot) throw notFound('Slot tidak ditemukan');
  if (slot.status !== 'AVAILABLE') throw conflict('Slot yang sedang dipesan tidak bisa dihapus');

  // Keep slots referenced by past bookings for history; just block them.
  const where = { id: slot.id, status: 'AVAILABLE' as const };
  const { count } = slot._count.bookings
    ? await prisma.availabilitySlot.updateMany({ where, data: { status: 'BLOCKED' } })
    : await prisma.availabilitySlot.deleteMany({ where });
  if (!count) throw conflict('Slot baru saja dipesan');
  await audit(req, { action: 'psychologist.remove_slot', entityType: 'AvailabilitySlot', entityId: slot.id });
}
