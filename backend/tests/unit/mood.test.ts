import { describe, expect, it } from 'vitest';
import { addDays, currentStreak, localDate, summarize, type DayMood, type RelaxRecord } from '../../src/modules/mood/mood.stats';

const day = (date: string, mood: number, extra: Partial<DayMood> = {}): DayMood => ({
  date,
  mood,
  emotions: [],
  factors: [],
  crisis: false,
  ...extra,
});

describe('mood dates', () => {
  it('uses the Asia/Jakarta calendar day, not the UTC day', () => {
    expect(localDate(new Date('2026-11-28T16:59:00Z'))).toBe('2026-11-28');
    expect(localDate(new Date('2026-11-28T17:00:00Z'))).toBe('2026-11-29');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('keeps the streak alive until the day ends, and breaks it on a gap', () => {
    const dates = ['2026-11-28', '2026-11-27', '2026-11-26', '2026-11-24'];
    expect(currentStreak(dates, '2026-11-29')).toBe(3);
    expect(currentStreak(['2026-11-29', ...dates], '2026-11-29')).toBe(4);
    expect(currentStreak(['2026-11-27'], '2026-11-29')).toBe(0);
  });
});

describe('mood summary', () => {
  const today = '2026-11-29'; // Sunday

  it('summarises only the window and compares it with the preceding one', () => {
    const s = summarize(
      [
        day('2026-11-29', 4, { emotions: ['tenang', 'senang'], factors: ['olahraga'] }),
        day('2026-11-27', 5, { emotions: ['senang'], factors: ['olahraga', 'tidur'] }),
        day('2026-11-23', 2, { emotions: ['cemas'], factors: ['pekerjaan'] }),
        day('2026-11-22', 1), // previous 7-day window
        day('2026-11-15', 5), // outside both windows
      ],
      today,
      7,
    );
    expect(s).toMatchObject({ from: '2026-11-23', to: today, entryCount: 3, average: 3.7, previousAverage: 1 });
    expect(s.series).toHaveLength(7);
    expect(s.series[0]).toEqual({ date: '2026-11-23', mood: 2 });
    expect(s.series[5]).toEqual({ date: '2026-11-28', mood: null });
    expect(s.distribution).toEqual([0, 1, 0, 1, 1]);
    expect(s.emotions).toEqual([
      { key: 'senang', count: 2 },
      { key: 'cemas', count: 1 },
      { key: 'tenang', count: 1 },
    ]);
    expect(s.factors[0]).toEqual({ key: 'olahraga', count: 2, average: 4.5 });
    expect(s.weekdays[0]).toEqual({ day: 0, count: 1, average: 4 });
    expect(s.weekdays[1]).toEqual({ day: 1, count: 1, average: 2 });
    expect(s.support).toBe(false);
  });

  it('suggests support after several low days or any crisis-flagged entry', () => {
    const low = [day('2026-11-29', 2), day('2026-11-28', 1), day('2026-11-27', 2)];
    expect(summarize(low, today, 30).support).toBe(true);
    // Two check-ins are not enough to call it a pattern.
    expect(summarize(low.slice(0, 2), today, 30).support).toBe(false);

    const flagged = summarize([day('2026-11-10', 4, { crisis: true })], today, 30);
    expect(flagged).toMatchObject({ crisis: true, support: true });
  });

  it('suggests support when "Sangat buruk" is picked often across check-ins and game mood checks', () => {
    const game = (date: string, moodBefore: number | null, moodAfter: number | null): RelaxRecord => ({
      date,
      game: 'napas-tenang',
      moodBefore,
      moodAfter,
    });
    const entries = [day('2026-11-28', 1), day('2026-11-27', 4), day('2026-11-26', 4)];
    expect(summarize(entries, today, 7, [game('2026-11-29', 1, 2)]).support).toBe(false);
    expect(summarize(entries, today, 7, [game('2026-11-29', 1, 1)]).support).toBe(true);
    // Picks older than 7 days no longer count.
    expect(summarize(entries, today, 30, [game('2026-11-20', 1, 1)]).support).toBe(false);
  });

  it('summarises the before/after mood change of game sessions in the window', () => {
    const { relax } = summarize([], today, 7, [
      { date: '2026-11-29', game: 'napas-tenang', moodBefore: 2, moodAfter: 4 },
      { date: '2026-11-28', game: 'napas-tenang', moodBefore: 3, moodAfter: 3 },
      { date: '2026-11-27', game: 'cari-katak', moodBefore: 3, moodAfter: 4 },
      { date: '2026-11-26', game: 'warnai-katak', moodBefore: null, moodAfter: 4 },
      { date: '2026-11-10', game: 'cari-katak', moodBefore: 1, moodAfter: 5 },
    ]);
    expect(relax).toEqual({
      sessions: 4,
      rated: 3,
      averageBefore: 2.7,
      averageAfter: 3.7,
      averageChange: 1,
      improved: 2,
      games: [
        { game: 'napas-tenang', rated: 2, averageChange: 1 },
        { game: 'cari-katak', rated: 1, averageChange: 1 },
      ],
    });
  });
});
