import type { FrogWardrobe, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { decryptJson } from '../../lib/crypto';
import { AppError, conflict, notFound } from '../../lib/errors';
import { addDays, fromDbDate, localDate, toDbDate } from '../mood/mood.stats';
import { ensureWardrobe } from './rewards';
import {
  CATALOG,
  MAX_RELAX_REWARDS_PER_DAY,
  SEED_REWARDS,
  giftFor,
  itemByCode,
  ownedCodes,
  sanitizeOutfit,
  validateOutfit,
  type Outfit,
} from './wardrobe.catalog';

/** Days away before Kodo gives an extra-warm welcome back (never a penalty). */
const WELCOME_BACK_DAYS = 3;

const isOn = (d: Date | null, date: string) => Boolean(d && fromDbDate(d) === date);

function present(w: FrogWardrobe, today: string) {
  const owned = ownedCodes(w.items);
  return {
    seeds: w.seeds,
    owned: [...owned],
    outfit: sanitizeOutfit(w.outfit, owned),
    today: {
      giftClaimed: isOn(w.giftOn, today),
      checkIn: isOn(w.checkInRewardOn, today),
      journal: isOn(w.journalRewardOn, today),
      relax: isOn(w.relaxRewardOn, today) ? w.relaxRewards : 0,
    },
  };
}

/** Only the mood score of today's check-in, used for Kodo's expression and the "follow my mood" color. */
async function moodToday(userId: string, today: string) {
  const row = await prisma.moodEntry.findUnique({
    where: { userId_entryDate: { userId, entryDate: toDbDate(today) } },
    select: { contentEnc: true },
  });
  return row ? decryptJson<{ mood: number }>(row.contentEnc).mood : null;
}

export async function getWardrobe(userId: string) {
  const today = localDate();
  const [w, todayMood] = await Promise.all([ensureWardrobe(userId), moodToday(userId, today)]);
  const lastVisit = w.lastVisitOn ? fromDbDate(w.lastVisitOn) : null;
  if (lastVisit !== today) {
    await prisma.frogWardrobe.update({ where: { userId }, data: { lastVisitOn: toDbDate(today) } });
  }
  return {
    ...present(w, today),
    todayMood,
    firstVisit: lastVisit === null,
    welcomeBack: lastVisit !== null && lastVisit <= addDays(today, -WELCOME_BACK_DAYS),
    catalog: CATALOG,
    rewards: { ...SEED_REWARDS, relaxPerDay: MAX_RELAX_REWARDS_PER_DAY },
  };
}

const OUTFIT_ERRORS = {
  unknown: 'Item tidak dikenal',
  category: 'Item tidak cocok untuk bagian ini',
  vip: 'Tema VIP masih berupa pratinjau dan belum bisa dipakai',
  'not-owned': 'Item ini belum kamu miliki',
} as const;

export async function saveOutfit(userId: string, input: Outfit) {
  const w = await ensureWardrobe(userId);
  const result = validateOutfit(input, ownedCodes(w.items));
  if ('problem' in result) {
    throw new AppError(400, 'INVALID_OUTFIT', `${OUTFIT_ERRORS[result.problem.reason]}: ${result.problem.code}`);
  }
  const updated = await prisma.frogWardrobe.update({
    where: { userId },
    data: { outfit: result.outfit as unknown as Prisma.InputJsonObject },
  });
  return present(updated, localDate());
}

/** Exchanges lotus seeds for an item. Seeds are earned only, never sold, so no real money is involved. */
export async function purchase(userId: string, code: string) {
  const item = itemByCode(code);
  if (!item) throw notFound('Item tidak ditemukan');
  if (item.vip) throw new AppError(400, 'VIP_PREVIEW', 'Tema VIP masih berupa pratinjau dan belum bisa dimiliki');
  const w = await ensureWardrobe(userId);
  if (ownedCodes(w.items).has(code)) throw conflict('Item ini sudah jadi milikmu');

  const { count } = await prisma.frogWardrobe.updateMany({
    where: { userId, seeds: { gte: item.price }, NOT: { items: { has: code } } },
    data: { seeds: { decrement: item.price }, items: { push: code } },
  });
  if (!count) {
    throw new AppError(400, 'NOT_ENOUGH_SEEDS', 'Biji teratai belum cukup. Kumpulkan lagi lewat kebiasaan kecil, pelan-pelan saja.');
  }
  const updated = await prisma.frogWardrobe.findUniqueOrThrow({ where: { userId } });
  return present(updated, localDate());
}

/** A small, certain daily gift: a new item, or a few seeds once every small item is owned. */
export async function claimGift(userId: string) {
  const today = localDate();
  const day = toDbDate(today);
  const w = await ensureWardrobe(userId);
  const alreadyClaimed = conflict('Hadiah hari ini sudah diambil. Sampai jumpa besok, ya!');
  if (isOn(w.giftOn, today)) throw alreadyClaimed;

  const item = giftFor(userId, today, ownedCodes(w.items));
  const notClaimed = { OR: [{ giftOn: null }, { giftOn: { lt: day } }] };
  const { count } = item
    ? await prisma.frogWardrobe.updateMany({
        where: { userId, ...notClaimed, NOT: { items: { has: item.code } } },
        data: { giftOn: day, items: { push: item.code } },
      })
    : await prisma.frogWardrobe.updateMany({
        where: { userId, ...notClaimed },
        data: { giftOn: day, seeds: { increment: SEED_REWARDS.gift } },
      });
  if (!count) throw alreadyClaimed;

  const updated = await prisma.frogWardrobe.findUniqueOrThrow({ where: { userId } });
  return {
    gift: item ? { type: 'item' as const, item: item.code } : { type: 'seeds' as const, seeds: SEED_REWARDS.gift },
    wardrobe: present(updated, today),
  };
}
