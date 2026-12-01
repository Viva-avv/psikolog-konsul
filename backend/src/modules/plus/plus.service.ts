import crypto from 'crypto';
import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { audit } from '../../lib/audit';
import { logger } from '../../lib/logger';
import { conflict, notFound } from '../../lib/errors';
import {
  createSnapTransaction,
  FAILED_STATUSES,
  getTransactionStatus,
  isPaidStatus,
  type MidtransStatus,
} from '../../lib/midtrans';
import { getFeeSettings } from '../pricing/pricing.service';
import {
  canExtend,
  membership,
  nextPeriod,
  PLUS_CHECKOUT_MINUTES,
  PLUS_DEFAULT_PRICE,
  PLUS_ORDER_PREFIX,
  PLUS_PERIOD_DAYS,
} from './plus';

type Db = Prisma.TransactionClient | typeof prisma;

/** Midtrans statuses for money returned after settlement (full refund or chargeback). */
const REVERSED_STATUSES = new Set(['refund', 'chargeback']);

const longDate = (d: Date) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(d);

export async function getMembership(userId: string, db: Db = prisma, now = new Date()) {
  const rows = await db.plusPurchase.findMany({
    where: { userId, status: 'SETTLED', endsAt: { gt: now } },
    select: { startsAt: true, endsAt: true },
  });
  const periods = rows.flatMap((r) => (r.startsAt && r.endsAt ? [{ startsAt: r.startsAt, endsAt: r.endsAt }] : []));
  return membership(periods, now);
}

export const isPlusMember = async (userId: string, db: Db = prisma) => (await getMembership(userId, db)).active;

// ---------- Price (admin) ----------

export async function getPlusSettings(db: Db = prisma) {
  const row = await db.platformSettings.findUnique({ where: { id: 1 } });
  return { price: row?.plusPrice ?? PLUS_DEFAULT_PRICE, updatedAt: row?.updatedAt ?? null };
}

/** Applies to checkouts started from now on; paid periods keep the price they were bought for. */
export async function updatePlusPrice(req: Request, price: number) {
  const before = await getPlusSettings();
  const row = await prisma.platformSettings.upsert({
    where: { id: 1 },
    create: { id: 1, plusPrice: price, updatedById: req.user!.id },
    update: { plusPrice: price, updatedById: req.user!.id },
  });
  await audit(req, {
    action: 'admin.plus_price',
    entityType: 'PlatformSettings',
    metadata: { from: before.price, to: row.plusPrice },
  });
  return { price: row.plusPrice, updatedAt: row.updatedAt };
}

// ---------- Member ----------

const isPayable = (p: { createdAt: Date }, now: Date) =>
  now.getTime() - p.createdAt.getTime() < PLUS_CHECKOUT_MINUTES * 60_000;

/** Everything the "Ruang Pulih Plus" page in the profile shows: price, benefit maths, membership, history. */
export async function getStatus(userId: string) {
  const now = new Date();
  const [settings, fee, member, purchases, savings] = await Promise.all([
    getPlusSettings(),
    getFeeSettings(),
    getMembership(userId, prisma, now),
    prisma.plusPurchase.findMany({
      where: { userId, status: { in: ['PENDING', 'SETTLED', 'REFUNDED'] } },
      select: { id: true, amount: true, status: true, startsAt: true, endsAt: true, paidAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
    prisma.booking.aggregate({
      where: { userId, platformFeeWaived: { gt: 0 }, status: { in: ['CONFIRMED', 'COMPLETED'] } },
      _sum: { platformFeeWaived: true },
      _count: { _all: true },
    }),
  ]);
  const pending = purchases.find((p) => p.status === 'PENDING' && isPayable(p, now)) ?? null;
  return {
    price: settings.price,
    periodDays: PLUS_PERIOD_DAYS,
    autoRenew: false,
    fee: { feePercentBps: fee.feePercentBps, feeFlat: fee.feeFlat },
    active: member.active,
    activeUntil: member.activeUntil,
    canExtend: canExtend(member.activeUntil, now),
    pending: pending && { id: pending.id, amount: pending.amount, createdAt: pending.createdAt },
    savings: { sessions: savings._count._all, amount: savings._sum.platformFeeWaived ?? 0 },
    purchases: purchases.filter((p) => p.status !== 'PENDING'),
  };
}

/** Starts (or resumes) paying for one 30-day period. Never charges by itself: the member pays in Midtrans Snap. */
export async function startCheckout(req: Request, userId: string) {
  const now = new Date();
  const member = await getMembership(userId, prisma, now);
  if (!canExtend(member.activeUntil, now)) {
    throw conflict(
      `Ruang Pulih Plus kamu sudah dibayar sampai ${longDate(member.activeUntil!)}. Perpanjangan bisa dilakukan saat sisa masanya ${PLUS_PERIOD_DAYS} hari atau kurang.`,
    );
  }

  const pending = await prisma.plusPurchase.findFirst({ where: { userId, status: 'PENDING' }, orderBy: { createdAt: 'desc' } });
  if (pending?.snapToken && isPayable(pending, now)) {
    return { purchaseId: pending.id, token: pending.snapToken, redirectUrl: pending.snapRedirectUrl };
  }
  // Older checkouts can no longer be paid in Snap. A late settlement notification still settles them (see below).
  await prisma.plusPurchase.updateMany({ where: { userId, status: 'PENDING' }, data: { status: 'EXPIRED' } });

  const [{ price }, user] = await Promise.all([
    getPlusSettings(),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { fullName: true } }),
  ]);
  const id = crypto.randomUUID();
  const orderId = `${PLUS_ORDER_PREFIX}${id.slice(0, 8)}-${Date.now().toString(36)}`;
  const snap = await createSnapTransaction({
    orderId,
    items: [{ id: 'PLUS_PERIOD', name: `Ruang Pulih Plus ${PLUS_PERIOD_DAYS} hari`, price }],
    customerFirstName: user.fullName.split(' ')[0],
    expiryMinutes: PLUS_CHECKOUT_MINUTES,
  });
  await prisma.plusPurchase.create({
    data: { id, userId, orderId, amount: price, snapToken: snap.token, snapRedirectUrl: snap.redirect_url },
  });
  await audit(req, { action: 'plus.checkout', entityType: 'PlusPurchase', entityId: id, metadata: { orderId } });
  return { purchaseId: id, token: snap.token, redirectUrl: snap.redirect_url };
}

/** Idempotent, like booking payments: safe for webhook retries and manual syncs. */
export async function applyPlusStatus(status: MidtransStatus) {
  const purchase = await prisma.plusPurchase.findUnique({ where: { orderId: status.order_id } });
  if (!purchase) {
    logger.warn({ orderId: status.order_id }, 'Midtrans status for unknown Plus order');
    return;
  }
  if (Math.round(Number(status.gross_amount)) !== purchase.amount) {
    logger.error({ orderId: status.order_id }, 'Midtrans amount mismatch for Plus order, ignoring');
    return;
  }
  const ts = status.transaction_status;
  const common = { transactionStatus: ts, midtransTransactionId: status.transaction_id, paymentType: status.payment_type };

  if (isPaidStatus(status)) {
    const outcome = await prisma.$transaction(async (tx) => {
      // Locking the owner's row makes settlements for one member run one at a time, so two paid periods never overlap.
      const [owner] = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status::text AS status FROM "User" WHERE id = ${purchase.userId}::uuid FOR UPDATE`;
      const now = new Date();
      // Money for an account deleted meanwhile does not become a period; it is flagged for a manual refund.
      const refund = owner?.status === 'DELETED';
      // The paid period follows whatever the member already has, so paying early never loses days.
      const period = refund ? {} : nextPeriod((await getMembership(purchase.userId, tx, now)).activeUntil, now);
      const { count } = await tx.plusPurchase.updateMany({
        where: { id: purchase.id, status: { in: ['PENDING', 'FAILED', 'EXPIRED'] } },
        data: { ...common, status: 'SETTLED', paidAt: now, refundRequired: refund, ...period },
      });
      return count ? (refund ? 'plus.settled.refund' : 'plus.settled') : null;
    });
    if (outcome) await audit(null, { action: outcome, entityType: 'PlusPurchase', entityId: purchase.id });
    return;
  }

  if (REVERSED_STATUSES.has(ts)) {
    // Refunded or charged back in Midtrans: the period stops counting (membership and revenue only read SETTLED).
    const { count } = await prisma.plusPurchase.updateMany({
      where: { id: purchase.id, status: 'SETTLED' },
      data: { ...common, status: 'REFUNDED', refundRequired: false },
    });
    if (count) await audit(null, { action: 'plus.refunded', entityType: 'PlusPurchase', entityId: purchase.id });
    return;
  }

  if (FAILED_STATUSES.has(ts)) {
    await prisma.plusPurchase.updateMany({
      where: { id: purchase.id, status: 'PENDING' },
      data: { ...common, status: ts === 'expire' ? 'EXPIRED' : 'FAILED' },
    });
    return;
  }

  await prisma.plusPurchase.updateMany({ where: { id: purchase.id, status: 'PENDING' }, data: common });
}

export async function syncPurchase(userId: string, purchaseId: string) {
  const purchase = await prisma.plusPurchase.findFirst({ where: { id: purchaseId, userId }, select: { orderId: true } });
  if (!purchase) throw notFound('Transaksi tidak ditemukan');
  const status = await getTransactionStatus(purchase.orderId);
  if (status) await applyPlusStatus(status);
  return getStatus(userId);
}

// ---------- Trial report (admin, aggregates only) ----------

/**
 * What the admin needs before fixing a permanent price: how many sessions members book, how much admin fee was
 * waived against Plus income, and how many paid transactions Ruang Pulih carries without an admin fee to cover their
 * payment-gateway cost. Member sessions are the paid ones booked with the fee waived.
 */
export async function plusReport(since: Date, now = new Date()) {
  const settled = { status: 'SETTLED' as const };
  const [active, members, income, sessions] = await Promise.all([
    prisma.plusPurchase.findMany({
      where: { ...settled, startsAt: { lte: now }, endsAt: { gt: now } },
      distinct: ['userId'],
      select: { userId: true },
    }),
    prisma.plusPurchase.findMany({
      where: { ...settled, startsAt: { lt: now }, endsAt: { gt: since } },
      distinct: ['userId'],
      select: { userId: true },
    }),
    prisma.plusPurchase.aggregate({
      where: { ...settled, refundRequired: false, paidAt: { gte: since } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.booking.aggregate({
      where: { platformFeeWaived: { gt: 0 }, payment: { ...settled, paidAt: { gte: since } } },
      _sum: { platformFeeWaived: true },
      _count: { _all: true },
    }),
  ]);
  const memberSessions = sessions._count._all;
  return {
    activeMembers: active.length,
    membersInPeriod: members.length,
    revenueSettled: income._sum.amount ?? 0,
    purchasesSettled: income._count._all,
    memberSessionsPaid: memberSessions,
    averageSessionsPerMember: members.length ? Math.round((memberSessions / members.length) * 10) / 10 : null,
    adminFeesWaived: sessions._sum.platformFeeWaived ?? 0,
  };
}

// ---------- Refunds (admin) ----------

const refundWhere = { refundRequired: true, status: 'SETTLED' as const };

/** Plus payments received for deleted accounts, to refund in the Midtrans dashboard. */
export async function listPlusRefunds() {
  return prisma.plusPurchase.findMany({
    where: refundWhere,
    select: { id: true, orderId: true, amount: true, paymentType: true, paidAt: true },
    orderBy: { paidAt: 'asc' },
    take: 50,
  });
}

export const countPlusRefunds = () => prisma.plusPurchase.count({ where: refundWhere });

export async function markPlusRefunded(req: Request, purchaseId: string) {
  const { count } = await prisma.plusPurchase.updateMany({
    where: { id: purchaseId, ...refundWhere },
    data: { status: 'REFUNDED', refundRequired: false },
  });
  if (!count) throw notFound('Pembayaran tidak ditemukan atau tidak memerlukan refund');
  await audit(req, { action: 'admin.plus_refunded', entityType: 'PlusPurchase', entityId: purchaseId });
}
