import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  sendMail: vi.fn(async () => true),
}));

vi.mock('../../src/lib/prisma', () => ({
  prisma: { booking: { findMany: mocks.findMany, updateMany: mocks.updateMany } },
}));
vi.mock('../../src/lib/mailer', () => ({ sendMail: mocks.sendMail }));

const { sendDueReminders } = await import('../../src/modules/bookings/reminders');

const now = new Date('2026-12-01T01:00:00Z');
const booking = (id: string, minutesAhead: number, reminderStage = 0) => ({
  id,
  reminderStage,
  slot: { startAt: new Date(now.getTime() + minutesAhead * 60_000) },
  user: { email: `klien-${id}@contoh.id`, status: 'ACTIVE' },
  psychologist: { user: { email: `psikolog-${id}@contoh.id`, status: 'ACTIVE' } },
  // Present on the row to prove nothing personal leaks into the email even if it were loaded.
  clientName: 'Rahasia Klien',
});

beforeEach(() => {
  mocks.findMany.mockReset();
  mocks.updateMany.mockReset().mockResolvedValue({ count: 1 });
  mocks.sendMail.mockClear();
});

describe('session reminders', () => {
  it('sends the day-before and hour-before reminders to both parties, without names or session content', async () => {
    mocks.findMany.mockResolvedValue([booking('a', 20 * 60), booking('b', 45, 1)]);
    expect(await sendDueReminders(now)).toBe(2);

    expect(mocks.updateMany).toHaveBeenCalledWith({ where: { id: 'a', reminderStage: { lt: 1 } }, data: { reminderStage: 1 } });
    expect(mocks.updateMany).toHaveBeenCalledWith({ where: { id: 'b', reminderStage: { lt: 2 } }, data: { reminderStage: 2 } });
    const recipients = mocks.sendMail.mock.calls.map(([m]) => (m as { to: string }).to);
    expect(recipients).toEqual(['klien-a@contoh.id', 'psikolog-a@contoh.id', 'klien-b@contoh.id', 'psikolog-b@contoh.id']);

    const sent = JSON.stringify(mocks.sendMail.mock.calls);
    expect(sent).not.toContain('Rahasia');
    expect(sent).toContain('WIB');
    expect(sent).toContain('tidak memuat nama, topik, atau isi sesi');
  });

  it('skips reminders already claimed (by this stage or another worker)', async () => {
    mocks.findMany.mockResolvedValue([booking('a', 20 * 60, 1), booking('b', 45)]);
    mocks.updateMany.mockResolvedValue({ count: 0 });
    expect(await sendDueReminders(now)).toBe(0);
    expect(mocks.updateMany).toHaveBeenCalledTimes(1);
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
});
