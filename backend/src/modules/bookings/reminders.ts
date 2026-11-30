import { prisma } from '../../lib/prisma';
import { notify, templates } from '../../lib/notifications';

const HOUR_MS = 3_600_000;

/**
 * Day-before and hour-before reminders for confirmed sessions, to the client and the psychologist.
 * Content-free by construction: templates only receive the start time (no names, topics or notes).
 * A conditional stage update claims each reminder, so parallel workers never send it twice.
 */
export async function sendDueReminders(now = new Date()) {
  const dayAhead = new Date(now.getTime() + 24 * HOUR_MS);
  const hourAhead = new Date(now.getTime() + HOUR_MS);
  const due = await prisma.booking.findMany({
    where: { status: 'CONFIRMED', reminderStage: { lt: 2 }, slot: { startAt: { gt: now, lte: dayAhead } } },
    select: {
      id: true,
      reminderStage: true,
      slot: { select: { startAt: true } },
      user: { select: { email: true, status: true } },
      psychologist: { select: { user: { select: { email: true, status: true } } } },
    },
    take: 200,
  });

  let sent = 0;
  for (const b of due) {
    const stage = b.slot.startAt <= hourAhead ? 2 : 1;
    if (b.reminderStage >= stage) continue;
    const { count } = await prisma.booking.updateMany({
      where: { id: b.id, reminderStage: { lt: stage } },
      data: { reminderStage: stage },
    });
    if (!count) continue;
    if (b.user.status === 'ACTIVE') await notify(b.user.email, templates.sessionReminder('CLIENT', b.slot.startAt));
    if (b.psychologist.user.status === 'ACTIVE') {
      await notify(b.psychologist.user.email, templates.sessionReminder('PSYCHOLOGIST', b.slot.startAt));
    }
    sent++;
  }
  return sent;
}
