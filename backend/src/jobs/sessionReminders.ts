import { logger } from '../lib/logger';
import { sendDueReminders } from '../modules/bookings/reminders';

const INTERVAL_MS = 60_000;

export function startReminderJob() {
  const timer = setInterval(async () => {
    try {
      const sent = await sendDueReminders();
      if (sent) logger.info({ sent }, 'Sent session reminders');
    } catch (err) {
      logger.error({ err }, 'Reminder job failed');
    }
  }, INTERVAL_MS);
  timer.unref();
  return timer;
}
