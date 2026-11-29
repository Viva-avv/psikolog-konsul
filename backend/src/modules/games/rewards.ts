import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { localDate, toDbDate } from '../mood/mood.stats';
import { DEFAULT_OUTFIT, MAX_RELAX_REWARDS_PER_DAY, SEED_REWARDS } from './wardrobe.catalog';

/** Kodo's wardrobe, created on first use with a small welcome gift of lotus seeds. */
export async function ensureWardrobe(userId: string) {
  try {
    return await prisma.frogWardrobe.upsert({
      where: { userId },
      create: { userId, seeds: SEED_REWARDS.welcome, outfit: DEFAULT_OUTFIT as unknown as Prisma.InputJsonObject },
      update: {},
    });
  } catch (err) {
    // Two first requests racing on the insert: the other one created it.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return prisma.frogWardrobe.findUniqueOrThrow({ where: { userId } });
    }
    throw err;
  }
}

export type Habit = 'checkIn' | 'journal' | 'relax';

const notOn = (day: Date, field: 'checkInRewardOn' | 'journalRewardOn' | 'relaxRewardOn') => ({
  OR: [{ [field]: null }, { [field]: { lt: day } }],
});

/**
 * Lotus seeds for one healthy habit, at most once per local day (relaxation sessions: a few per day).
 * Conditional updates keep it idempotent under concurrent requests. Returns the seeds given (0 if already).
 */
async function reward(userId: string, habit: Habit): Promise<number> {
  const day = toDbDate(localDate());
  const seeds = SEED_REWARDS[habit];
  if (habit === 'relax') {
    const first = await prisma.frogWardrobe.updateMany({
      where: { userId, ...notOn(day, 'relaxRewardOn') },
      data: { seeds: { increment: seeds }, relaxRewardOn: day, relaxRewards: 1 },
    });
    if (first.count) return seeds;
    const again = await prisma.frogWardrobe.updateMany({
      where: { userId, relaxRewardOn: day, relaxRewards: { lt: MAX_RELAX_REWARDS_PER_DAY } },
      data: { seeds: { increment: seeds }, relaxRewards: { increment: 1 } },
    });
    return again.count ? seeds : 0;
  }
  const field = habit === 'checkIn' ? 'checkInRewardOn' : 'journalRewardOn';
  const { count } = await prisma.frogWardrobe.updateMany({
    where: { userId, ...notOn(day, field) },
    data: { seeds: { increment: seeds }, [field]: day },
  });
  return count ? seeds : 0;
}

/** Never lets a reward problem fail the habit itself (saving a check-in or a game session). */
export async function rewardHabits(userId: string, habits: Habit[]): Promise<number> {
  if (!habits.length) return 0;
  try {
    await ensureWardrobe(userId);
    let total = 0;
    for (const habit of habits) total += await reward(userId, habit);
    return total;
  } catch (err) {
    logger.warn({ err }, 'Lotus seed reward failed');
    return 0;
  }
}
