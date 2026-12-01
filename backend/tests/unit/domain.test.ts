import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import { QUESTIONNAIRES, phq9SelfHarmAnswer, score } from '../../src/modules/ai/assessment/questionnaires';
import { verifySignature } from '../../src/lib/midtrans';
import { isSessionOpen, sessionWindow } from '../../src/modules/bookings/bookings.schema';
import {
  canApproveService,
  containsNik,
  documentApprovalError,
  namesMatch,
  overallStatus,
  serviceChecklist,
  type DocumentFacts,
} from '../../src/modules/psychologists/verification';
import { slotsFromPracticeHours } from '../../src/modules/psychologists/schedule.service';
import { bookingQuote, platformFeeFor, priceBooking, quote } from '../../src/modules/pricing/pricing';
import { canExtend, membership, nextPeriod } from '../../src/modules/plus/plus';

describe('PHQ-9 / GAD-7 scoring', () => {
  const answersFor = (total: number, items: number) =>
    Array.from({ length: items }, (_, i) => Math.max(0, Math.min(3, total - i * 3)));

  it('has the standard number of items', () => {
    expect(QUESTIONNAIRES.PHQ9.items).toHaveLength(9);
    expect(QUESTIONNAIRES.GAD7.items).toHaveLength(7);
  });

  it.each([
    [0, 'Minimal'],
    [4, 'Minimal'],
    [5, 'Ringan'],
    [10, 'Sedang'],
    [15, 'Cukup berat'],
    [20, 'Berat'],
    [27, 'Berat'],
  ])('PHQ-9 total %i -> %s', (total, severity) => {
    expect(score('PHQ9', answersFor(total, 9))).toEqual({ score: total, severity });
  });

  it.each([
    [4, 'Minimal'],
    [9, 'Ringan'],
    [14, 'Sedang'],
    [21, 'Berat'],
  ])('GAD-7 total %i -> %s', (total, severity) => {
    expect(score('GAD7', answersFor(total, 7)).severity).toBe(severity);
  });

  it('reads PHQ-9 item 9 (self-harm) for crisis escalation', () => {
    expect(phq9SelfHarmAnswer([0, 0, 0, 0, 0, 0, 0, 0, 2])).toBe(2);
    expect(phq9SelfHarmAnswer([3, 3, 3, 3, 3, 3, 3, 3, 0])).toBe(0);
  });
});

describe('Midtrans notification signature', () => {
  const base = { order_id: 'PSI-abc-1', status_code: '200', gross_amount: '150000.00', transaction_status: 'settlement' };
  const sig = crypto
    .createHash('sha512')
    .update(`${base.order_id}${base.status_code}${base.gross_amount}SB-Mid-server-TEST`)
    .digest('hex');

  it('accepts a valid signature', () => {
    expect(verifySignature({ ...base, signature_key: sig })).toBe(true);
  });

  it('rejects tampered amount, missing or malformed signatures', () => {
    expect(verifySignature({ ...base, gross_amount: '1.00', signature_key: sig })).toBe(false);
    expect(verifySignature(base)).toBe(false);
    expect(verifySignature({ ...base, signature_key: 'abc' })).toBe(false);
  });
});

describe('session window', () => {
  const start = new Date('2026-12-01T10:00:00Z');
  const end = new Date('2026-12-01T11:00:00Z');

  it('opens 10 minutes before and closes 15 minutes after', () => {
    expect(sessionWindow(start, end)).toEqual({
      opensAt: new Date('2026-12-01T09:50:00Z'),
      closesAt: new Date('2026-12-01T11:15:00Z'),
    });
  });

  it.each([
    ['2026-12-01T09:49:59Z', false],
    ['2026-12-01T09:50:00Z', true],
    ['2026-12-01T10:30:00Z', true],
    ['2026-12-01T11:15:00Z', true],
    ['2026-12-01T11:15:01Z', false],
  ])('at %s open=%s', (now, open) => {
    expect(isSessionOpen(start, end, new Date(now))).toBe(open);
  });
});

describe('psychologist licence verification', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const doc = (type: DocumentFacts['type'], extra: Partial<DocumentFacts> = {}): DocumentFacts => ({
    type,
    status: 'APPROVED',
    checkMethod: 'REGISTRY_LOOKUP',
    expiresAt: null,
    practicePlace: type === 'SIP' ? 'Klinik Sehat Jiwa, Bandung' : null,
    ...extra,
  });
  const facts = (documents: DocumentFacts[], extra = {}) => ({ emailVerified: true, identityChecked: true, documents, ...extra });

  it('approves non-clinical services with a HIMPSI STR and SILP checked against the issuer', () => {
    expect(canApproveService('NON_CLINICAL', facts([doc('STR_HIMPSI'), doc('SILP')]), now)).toBe(true);
  });

  it('never approves clinical practice on a SILP: it needs a KKI STR and a SIP for the practice place', () => {
    const nonClinical = facts([doc('STR_HIMPSI'), doc('SILP')]);
    expect(canApproveService('CLINICAL', nonClinical, now)).toBe(false);
    expect(canApproveService('CLINICAL', facts([doc('STR_KKI'), doc('SILP')]), now)).toBe(false);
    expect(canApproveService('CLINICAL', facts([doc('STR_KKI'), doc('SIP')]), now)).toBe(true);
    expect(canApproveService('CLINICAL', facts([doc('STR_KKI'), doc('SIP', { practicePlace: null })]), now)).toBe(false);
  });

  it('accepts a legacy SIPP only when confirmed directly with the issuer', () => {
    expect(documentApprovalError(doc('SIPP'), 'REGISTRY_LOOKUP', now)).toMatch(/penerbit/);
    expect(canApproveService('NON_CLINICAL', facts([doc('STR_HIMPSI'), doc('SIPP')]), now)).toBe(false);
    const confirmed = doc('SIPP', { checkMethod: 'ISSUER_CONFIRMATION' });
    expect(canApproveService('NON_CLINICAL', facts([doc('STR_HIMPSI'), confirmed]), now)).toBe(true);
  });

  it('ignores expired, unreviewed, or unchecked licences', () => {
    const expired = doc('SILP', { expiresAt: new Date('2026-11-30T00:00:00Z') });
    expect(documentApprovalError(expired, 'ISSUER_CONFIRMATION', now)).toMatch(/kedaluwarsa/);
    expect(canApproveService('NON_CLINICAL', facts([doc('STR_HIMPSI'), expired]), now)).toBe(false);
    expect(canApproveService('NON_CLINICAL', facts([doc('STR_HIMPSI'), doc('SILP', { status: 'PENDING' })]), now)).toBe(false);
    expect(canApproveService('NON_CLINICAL', facts([doc('STR_HIMPSI'), doc('SILP', { checkMethod: null })]), now)).toBe(false);
  });

  it('requires a verified email and an identity check, not only licences', () => {
    const docs = [doc('STR_HIMPSI'), doc('SILP')];
    const unmet = (f: object) => serviceChecklist('NON_CLINICAL', facts(docs, f), now).filter((c) => !c.met).map((c) => c.key);
    expect(unmet({ emailVerified: false })).toEqual(['email']);
    expect(unmet({ identityChecked: false })).toEqual(['identity']);
  });

  it('derives the account status from per-service decisions', () => {
    expect(overallStatus([])).toBe('PENDING');
    expect(overallStatus([{ status: 'REJECTED' }, { status: 'APPROVED' }])).toBe('VERIFIED');
    expect(overallStatus([{ status: 'REJECTED' }, { status: 'PENDING' }])).toBe('PENDING');
    expect(overallStatus([{ status: 'REJECTED' }, { status: 'REJECTED' }])).toBe('REJECTED');
  });

  it('hints name matches regardless of honorifics and degrees, and spots NIKs in notes', () => {
    expect(namesMatch('Siti Aminah', 'Dr. SITI AMINAH, M.Psi., Psikolog')).toBe(true);
    expect(namesMatch('Siti Aminah', 'Siti Amina')).toBe(false);
    expect(namesMatch('Siti Aminah', null)).toBe(false);
    expect(containsNik('KTP 3174 0512 3456 0001 ditunjukkan')).toBe(true);
    expect(containsNik('Video call 5 menit, nama & foto cocok')).toBe(false);
  });
});

describe('practice hours (WIB)', () => {
  // 2026-11-30 is a Monday; 07:00 WIB.
  const from = new Date('2026-11-30T00:00:00Z');
  const to = new Date('2026-12-07T00:00:00Z');

  it('expands weekly hours into slots in WIB, including windows that cross the UTC date', () => {
    const slots = slotsFromPracticeHours(
      {
        sessionMinutes: 60,
        breakMinutes: 15,
        windows: [
          { weekday: 1, start: '09:00', end: '12:00' },
          { weekday: 2, start: '06:00', end: '07:00' },
        ],
      },
      from,
      to,
    );
    expect(slots.map((s) => s.startAt.toISOString())).toEqual([
      '2026-11-30T02:00:00.000Z', // Mon 09:00 WIB
      '2026-11-30T03:15:00.000Z', // Mon 10:15 WIB; 11:30 would end after 12:00
      '2026-11-30T23:00:00.000Z', // Tue 06:00 WIB
    ]);
    expect(slots[0].endAt.toISOString()).toBe('2026-11-30T03:00:00.000Z');
  });

  it('skips past times and clashing overlapping windows', () => {
    const slots = slotsFromPracticeHours(
      {
        sessionMinutes: 60,
        breakMinutes: 0,
        windows: [
          { weekday: 1, start: '09:00', end: '11:00' },
          { weekday: 1, start: '09:30', end: '10:30' },
        ],
      },
      new Date('2026-11-30T02:30:00Z'),
      to,
    );
    expect(slots.map((s) => s.startAt.toISOString())).toEqual(['2026-11-30T03:00:00.000Z']);
  });
});

describe('session pricing', () => {
  const fee = { feePercentBps: 750, feeFlat: 2_000 }; // 7.5% + Rp2.000
  const slot = { psychologistId: 'p1', startAt: new Date('2026-12-01T02:00:00Z'), endAt: new Date('2026-12-01T03:00:00Z') };
  const rate = { psychologistId: 'p1', active: true, serviceApproved: true, durationMinutes: 60, price: 250_000 };

  it('adds the platform fee on top of the rate, in whole rupiah, and keeps free sessions free', () => {
    expect(quote(250_000, fee)).toEqual({ sessionFee: 250_000, platformFee: 20_750, total: 270_750 });
    expect(platformFeeFor(99_999, { feePercentBps: 333, feeFlat: 0 })).toBe(3_330);
    expect(quote(0, fee)).toEqual({ sessionFee: 0, platformFee: 0, total: 0 });
    expect(quote(150_000, { feePercentBps: 0, feeFlat: 0 }).total).toBe(150_000);
  });

  it('charges exactly the total the client confirmed, and refuses when the price changed meanwhile', () => {
    expect(priceBooking(rate, slot, fee, 270_750).total).toBe(270_750);
    expect(() => priceBooking({ ...rate, price: 300_000 }, slot, fee, 270_750)).toThrow(
      expect.objectContaining({ status: 409, code: 'PRICE_CHANGED' }),
    );
    expect(() => priceBooking(rate, slot, { feePercentBps: 1_000, feeFlat: 2_000 }, 270_750)).toThrow(
      expect.objectContaining({ code: 'PRICE_CHANGED' }),
    );
  });

  it('only books active rates of approved services, for the same psychologist and slot length', () => {
    const fails = (r: typeof rate | null, s = slot) => () => priceBooking(r, s, fee, 270_750);
    expect(fails(null)).toThrow(expect.objectContaining({ code: 'RATE_UNAVAILABLE' }));
    expect(fails({ ...rate, active: false })).toThrow(expect.objectContaining({ code: 'RATE_UNAVAILABLE' }));
    expect(fails({ ...rate, serviceApproved: false })).toThrow(expect.objectContaining({ code: 'RATE_UNAVAILABLE' }));
    expect(fails({ ...rate, psychologistId: 'p2' })).toThrow(expect.objectContaining({ code: 'RATE_UNAVAILABLE' }));
    expect(fails(rate, { ...slot, endAt: new Date('2026-12-01T02:45:00Z') })).toThrow(
      expect.objectContaining({ code: 'DURATION_MISMATCH' }),
    );
  });

  it('waives only the admin fee for Ruang Pulih Plus members; the rate and free sessions are unchanged', () => {
    const flat = { feePercentBps: 0, feeFlat: 10_000 };
    expect(bookingQuote(150_000, flat, false)).toEqual({ sessionFee: 150_000, platformFee: 10_000, platformFeeWaived: 0, total: 160_000 });
    expect(bookingQuote(150_000, flat, true)).toEqual({ sessionFee: 150_000, platformFee: 0, platformFeeWaived: 10_000, total: 150_000 });
    expect(bookingQuote(0, flat, true)).toEqual({ sessionFee: 0, platformFee: 0, platformFeeWaived: 0, total: 0 });
  });

  it('says so when the total changed because a Plus membership started or ended', () => {
    expect(priceBooking(rate, slot, fee, 250_000, true)).toMatchObject({ platformFee: 0, platformFeeWaived: 20_750, total: 250_000 });
    expect(() => priceBooking(rate, slot, fee, 250_000, false)).toThrow(
      expect.objectContaining({ code: 'PRICE_CHANGED', message: expect.stringMatching(/Plus kamu sudah berakhir.*270\.750/) }),
    );
    expect(() => priceBooking(rate, slot, fee, 270_750, true)).toThrow(
      expect.objectContaining({ code: 'PRICE_CHANGED', message: expect.stringContaining('anggota Ruang Pulih Plus') }),
    );
  });
});

describe('Ruang Pulih Plus membership', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const day = (n: number) => new Date(now.getTime() + n * 86_400_000);

  it('is active only inside a paid period, and periods paid ahead extend it', () => {
    expect(membership([], now)).toEqual({ active: false, activeUntil: null });
    expect(membership([{ startsAt: day(-31), endsAt: day(-1) }], now).active).toBe(false);
    expect(membership([{ startsAt: day(2), endsAt: day(32) }], now).active).toBe(false);
    expect(
      membership(
        [
          { startsAt: day(10), endsAt: day(40) },
          { startsAt: day(-20), endsAt: day(10) },
        ],
        now,
      ),
    ).toEqual({ active: true, activeUntil: day(40) });
  });

  it('starts a paid period where the current one ends, and allows paying ahead for one period only', () => {
    expect(nextPeriod(null, now)).toEqual({ startsAt: now, endsAt: day(30) });
    expect(nextPeriod(day(-3), now)).toEqual({ startsAt: now, endsAt: day(30) });
    expect(nextPeriod(day(5), now)).toEqual({ startsAt: day(5), endsAt: day(35) });
    expect(canExtend(null, now)).toBe(true);
    expect(canExtend(day(30), now)).toBe(true);
    expect(canExtend(day(31), now)).toBe(false);
  });
});
