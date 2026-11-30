import { z } from 'zod';

export const BOOKING_MIN_LEAD_MINUTES = 30;
export const PAYMENT_HOLD_MINUTES = 15;
export const USER_CANCEL_MIN_HOURS = 24;
export const MAX_PENDING_BOOKINGS_PER_USER = 2;
// Session room (chat/video) is open from 10 min before start until 15 min after end.
export const SESSION_OPEN_BEFORE_MIN = 10;
export const SESSION_CLOSE_AFTER_MIN = 15;

export function sessionWindow(startAt: Date, endAt: Date) {
  return {
    opensAt: new Date(startAt.getTime() - SESSION_OPEN_BEFORE_MIN * 60_000),
    closesAt: new Date(endAt.getTime() + SESSION_CLOSE_AFTER_MIN * 60_000),
  };
}

export function isSessionOpen(startAt: Date, endAt: Date, now = new Date()) {
  const { opensAt, closesAt } = sessionWindow(startAt, endAt);
  return now >= opensAt && now <= closesAt;
}

export const createBookingSchema = z.object({
  slotId: z.string().uuid(),
  // The chosen rate decides service, mode and duration (the slot must have the same length).
  rateId: z.string().uuid(),
  // Total the client saw on the confirmation screen; a mismatch means the price changed meanwhile.
  expectedTotal: z.number().int().min(0),
  // Informed consent to counselling with this psychologist (stored as COUNSELING_SERVICE consent).
  serviceConsent: z.literal(true, {
    errorMap: () => ({ message: 'Setujui persetujuan layanan (informed consent) untuk melanjutkan' }),
  }),
});

export const bookingListQuery = z.object({
  status: z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED']).optional(),
  // upcoming: not yet ended, soonest first; past: already started, newest first.
  when: z.enum(['upcoming', 'past']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const NOTE_PROGRESS = ['IMPROVING', 'STABLE', 'NEEDS_ATTENTION'] as const;

/** Partial update (autosave). Internal fields lock once finalised; the client summary locks once shared. */
export const noteSchema = z
  .object({
    content: z.string().max(10_000).optional(),
    progress: z.enum(NOTE_PROGRESS).nullable().optional(),
    followUp: z.string().max(3_000).optional(),
    clientSummary: z.string().max(5_000).optional(),
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), 'Tidak ada perubahan');

export const shareSummarySchema = z.object({ summaryId: z.string().uuid() });

export const rescheduleSchema = z
  .object({ slotId: z.string().uuid().optional(), startAt: z.coerce.date().optional() })
  .refine((d) => Boolean(d.slotId) !== Boolean(d.startAt), 'Pilih slot yang ada atau isi waktu baru (salah satu)');

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type BookingListQuery = z.infer<typeof bookingListQuery>;
export type NoteInput = z.infer<typeof noteSchema>;
export type RescheduleInput = z.infer<typeof rescheduleSchema>;
