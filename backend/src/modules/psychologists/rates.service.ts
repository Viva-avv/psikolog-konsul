import type { Request } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { audit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { quote } from '../pricing/pricing';
import { getFeeSettings } from '../pricing/pricing.service';
import type { CreateRateInput, UpdateRateInput } from './psychologists.schema';
import { requireOwnProfile } from './psychologists.service';

const SLOT_LOOKAHEAD_DAYS = 14;

/**
 * "Layanan & Tarif": rates per requested service, with what the client pays (rate + platform fee) and how many open
 * slots of each length exist, since a rate is only bookable on a slot of the same duration.
 */
export async function listOwnRates(userId: string) {
  const profile = await requireOwnProfile(userId);
  const now = new Date();
  const [services, fee, slots] = await Promise.all([
    prisma.psychologistService.findMany({
      where: { psychologistId: profile.id },
      select: {
        type: true,
        status: true,
        rates: { orderBy: [{ durationMinutes: 'asc' }, { mode: 'asc' }] },
      },
      orderBy: { type: 'asc' },
    }),
    getFeeSettings(),
    prisma.availabilitySlot.findMany({
      where: {
        psychologistId: profile.id,
        status: 'AVAILABLE',
        startAt: { gt: now, lt: new Date(now.getTime() + SLOT_LOOKAHEAD_DAYS * 86_400_000) },
      },
      select: { startAt: true, endAt: true },
    }),
  ]);

  const openSlotsByDuration: Record<number, number> = {};
  for (const s of slots) {
    const minutes = Math.round((s.endAt.getTime() - s.startAt.getTime()) / 60_000);
    openSlotsByDuration[minutes] = (openSlotsByDuration[minutes] ?? 0) + 1;
  }

  return {
    fee: { feePercentBps: fee.feePercentBps, feeFlat: fee.feeFlat },
    openSlotsByDuration,
    services: services.map((s) => ({
      type: s.type,
      status: s.status,
      rates: s.rates.map((r) => ({
        id: r.id,
        mode: r.mode,
        durationMinutes: r.durationMinutes,
        active: r.active,
        updatedAt: r.updatedAt,
        ...quote(r.price, fee),
      })),
    })),
  };
}

async function requireOwnRate(userId: string, rateId: string) {
  const profile = await requireOwnProfile(userId);
  const rate = await prisma.sessionRate.findFirst({ where: { id: rateId, psychologistId: profile.id } });
  if (!rate) throw notFound('Tarif tidak ditemukan');
  return rate;
}

export async function createRate(req: Request, userId: string, input: CreateRateInput) {
  const profile = await requireOwnProfile(userId);
  const service = await prisma.psychologistService.findUnique({
    where: { psychologistId_type: { psychologistId: profile.id, type: input.service } },
  });
  if (!service) throw badRequest('Ajukan layanan ini terlebih dahulu sebelum mengatur tarifnya');

  let rate;
  try {
    rate = await prisma.sessionRate.create({ data: { psychologistId: profile.id, ...input } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw conflict('Tarif untuk layanan, mode, dan durasi ini sudah ada. Ubah tarif yang ada.');
    }
    throw err;
  }
  await audit(req, {
    action: 'psychologist.rate_create',
    entityType: 'SessionRate',
    entityId: rate.id,
    metadata: { service: rate.service, mode: rate.mode, durationMinutes: rate.durationMinutes, price: rate.price },
  });
  return listOwnRates(userId);
}

/** Existing bookings keep the amounts they were booked with; only new bookings use the new price. */
export async function updateRate(req: Request, userId: string, rateId: string, input: UpdateRateInput) {
  const rate = await requireOwnRate(userId, rateId);
  const updated = await prisma.sessionRate.update({ where: { id: rate.id }, data: input });
  await audit(req, {
    action: 'psychologist.rate_update',
    entityType: 'SessionRate',
    entityId: rate.id,
    metadata: { fromPrice: rate.price, toPrice: updated.price, active: updated.active },
  });
  return listOwnRates(userId);
}

export async function deleteRate(req: Request, userId: string, rateId: string) {
  const rate = await requireOwnRate(userId, rateId);
  await prisma.sessionRate.delete({ where: { id: rate.id } });
  await audit(req, { action: 'psychologist.rate_delete', entityType: 'SessionRate', entityId: rate.id });
  return listOwnRates(userId);
}
