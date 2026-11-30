import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { audit } from '../../lib/audit';
import type { FeeSettings } from './pricing';

type Db = Prisma.TransactionClient | typeof prisma;

export async function getFeeSettings(db: Db = prisma): Promise<FeeSettings & { updatedAt: Date | null }> {
  const row = await db.platformSettings.findUnique({ where: { id: 1 } });
  return { feePercentBps: row?.feePercentBps ?? 0, feeFlat: row?.feeFlat ?? 0, updatedAt: row?.updatedAt ?? null };
}

/** Applies to bookings created from now on; existing bookings keep their snapshot. */
export async function updateFeeSettings(req: Request, input: FeeSettings) {
  const before = await getFeeSettings();
  const row = await prisma.platformSettings.upsert({
    where: { id: 1 },
    create: { id: 1, ...input, updatedById: req.user!.id },
    update: { ...input, updatedById: req.user!.id },
  });
  await audit(req, {
    action: 'admin.platform_fee',
    entityType: 'PlatformSettings',
    metadata: {
      from: { feePercentBps: before.feePercentBps, feeFlat: before.feeFlat },
      to: { feePercentBps: row.feePercentBps, feeFlat: row.feeFlat },
    },
  });
  return { feePercentBps: row.feePercentBps, feeFlat: row.feeFlat, updatedAt: row.updatedAt };
}
