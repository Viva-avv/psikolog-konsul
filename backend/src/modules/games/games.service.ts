import type { Request } from 'express';
import { prisma } from '../../lib/prisma';
import { encryptJson } from '../../lib/crypto';
import { audit } from '../../lib/audit';
import { requireConsent } from '../consents/consents.service';
import { habitProgress, supportNeeded } from '../mood/mood.service';
import { rewardHabits } from './rewards';
import type { SessionInput } from './games.schema';

/** Stored with the journal consent because the before/after checks are mood data. */
export async function recordSession(req: Request, userId: string, input: SessionInput) {
  await requireConsent(userId, 'STORE_JOURNAL');
  const row = await prisma.relaxSession.create({
    data: { userId, contentEnc: encryptJson(input) },
    select: { id: true, createdAt: true },
  });
  await audit(req, { action: 'relax.session', entityType: 'RelaxSession', entityId: row.id });
  return { ...row, seedsEarned: await rewardHabits(userId, ['relax']) };
}

/** Cumulative healthy-habit counts that unlock pond frogs (never streaks), plus the gentle support flag. */
export async function overview(userId: string) {
  const [habits, sessions, support] = await Promise.all([
    habitProgress(userId),
    prisma.relaxSession.count({ where: { userId } }),
    supportNeeded(userId),
  ]);
  return { progress: { ...habits, sessions }, support };
}
