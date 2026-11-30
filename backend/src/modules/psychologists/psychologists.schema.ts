import { z } from 'zod';
import { DOCUMENT_TYPES, SERVICE_TYPES, containsNik } from './verification';
import { MAX_FEE_FLAT, MAX_FEE_PERCENT_BPS, MAX_RATE, RATE_DURATIONS } from '../pricing/pricing';

export const MIN_SLOT_MINUTES = 30;
export const MAX_SLOT_MINUTES = 180;

export const idParams = z.object({ id: z.string().uuid() });

export const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
};

export const listPsychologistsQuery = z.object({
  specialization: z
    .string()
    .regex(/^[a-z0-9-]{1,50}$/)
    .optional(),
  ...pagination,
});

export const dateRangeQuery = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const profileSchema = z.object({
  title: z.string().trim().max(100).optional(),
  bio: z.string().trim().max(2000).optional(),
  yearsExperience: z.number().int().min(0).max(60),
  specializationIds: z.array(z.number().int().positive()).max(5).default([]),
});

// ---------- Layanan & Tarif ----------

const ratePrice = z.number().int().min(0, 'Tarif tidak boleh negatif').max(MAX_RATE, 'Tarif terlalu besar');

export const createRateSchema = z.object({
  service: z.enum(SERVICE_TYPES),
  mode: z.enum(['VIDEO', 'CHAT']),
  durationMinutes: z
    .number()
    .int()
    .refine((d) => (RATE_DURATIONS as readonly number[]).includes(d), `Durasi harus ${RATE_DURATIONS.join('/')} menit`),
  price: ratePrice,
});

export const updateRateSchema = z
  .object({ price: ratePrice.optional(), active: z.boolean().optional() })
  .refine((d) => d.price !== undefined || d.active !== undefined, 'Tidak ada perubahan');

export const feeSettingsSchema = z.object({
  feePercentBps: z.number().int().min(0).max(MAX_FEE_PERCENT_BPS, 'Biaya persentase maksimal 30%'),
  feeFlat: z.number().int().min(0).max(MAX_FEE_FLAT, 'Biaya tetap maksimal Rp100.000'),
});

export const createSlotsSchema = z.object({
  slots: z
    .array(
      z
        .object({ startAt: z.coerce.date(), endAt: z.coerce.date() })
        .refine((s) => {
          const minutes = (s.endAt.getTime() - s.startAt.getTime()) / 60_000;
          return minutes >= MIN_SLOT_MINUTES && minutes <= MAX_SLOT_MINUTES;
        }, `Durasi slot harus ${MIN_SLOT_MINUTES}-${MAX_SLOT_MINUTES} menit`),
    )
    .min(1)
    .max(50),
});

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);
const optionalText = (max: number) => z.preprocess(emptyToUndefined, z.string().trim().min(2).max(max).optional());

// Multipart fields arrive as strings.
export const documentSchema = z
  .object({
    type: z.enum(DOCUMENT_TYPES),
    number: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .regex(/^[A-Za-z0-9.\-/ ]+$/, 'Nomor dokumen hanya boleh huruf, angka, titik, strip, garis miring'),
    holderName: z.string().trim().min(2, 'Isi nama sesuai yang tertulis di dokumen').max(150),
    issuer: z.string().trim().min(2, 'Isi penerbit dokumen').max(150),
    practicePlace: optionalText(200),
    expiresAt: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  })
  .refine((d) => d.type !== 'SIP' || d.practicePlace, {
    path: ['practicePlace'],
    message: 'SIP wajib mencantumkan nama & alamat tempat praktik',
  })
  .refine((d) => !d.expiresAt || d.expiresAt > new Date(), { path: ['expiresAt'], message: 'Dokumen sudah kedaluwarsa' });

export const servicesSchema = z.object({
  types: z.array(z.enum(SERVICE_TYPES)).min(1, 'Pilih minimal satu layanan').max(SERVICE_TYPES.length),
});

export const verificationListQuery = z.object({
  status: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).default('PENDING'),
  ...pagination,
});

export const rejectSchema = z.object({ note: z.string().trim().min(5).max(500) });

const reviewNote = z.string().trim().max(500).optional();
const requireNoteOnReject = (d: { decision: string; note?: string }) => d.decision !== 'REJECTED' || (d.note?.length ?? 0) >= 5;
const noteMessage = { path: ['note'], message: 'Tulis alasan penolakan (min. 5 karakter)' };

export const identityCheckSchema = z.object({
  method: z.enum(['VIDEO_CALL', 'REGISTERED_CONTACT', 'EKYC_PROVIDER']),
  nameMatches: z.literal(true, { errorMap: () => ({ message: 'Identitas hanya bisa dicatat jika nama cocok' }) }),
  note: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !containsNik(v), 'Jangan menulis NIK atau nomor identitas di catatan')
    .optional(),
});

export const documentReviewSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    checkMethod: z.enum(['REGISTRY_LOOKUP', 'ISSUER_CONFIRMATION']).optional(),
    note: reviewNote,
  })
  .refine((d) => d.decision !== 'APPROVED' || d.checkMethod, {
    path: ['checkMethod'],
    message: 'Pilih cara dokumen dicocokkan dengan penerbit',
  })
  .refine(requireNoteOnReject, noteMessage);

export const serviceReviewSchema = z
  .object({ decision: z.enum(['APPROVED', 'REJECTED']), note: reviewNote })
  .refine(requireNoteOnReject, noteMessage);

export const serviceParams = z.object({ id: z.string().uuid(), type: z.enum(SERVICE_TYPES) });

// ---------- Schedule ----------

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam HH:MM');
export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export const practiceHoursSchema = z.object({
  sessionMinutes: z.number().int().min(MIN_SLOT_MINUTES).max(MAX_SLOT_MINUTES),
  breakMinutes: z.number().int().min(0).max(120),
  windows: z
    .array(
      z
        .object({ weekday: z.number().int().min(0).max(6), start: hhmm, end: hhmm })
        .refine((w) => toMinutes(w.end) > toMinutes(w.start), 'Jam selesai harus setelah jam mulai'),
    )
    .max(21),
});

export const openSlotsSchema = z.object({ weeks: z.number().int().min(1).max(4) });

export const timeOffSchema = z
  .object({
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    label: optionalText(60),
  })
  .refine((t) => t.endAt > t.startAt, { path: ['endAt'], message: 'Waktu selesai harus setelah waktu mulai' })
  .refine((t) => t.endAt.getTime() - t.startAt.getTime() <= 62 * 86_400_000, {
    path: ['endAt'],
    message: 'Waktu libur maksimal 62 hari sekali input',
  })
  .refine((t) => t.endAt > new Date(), { path: ['endAt'], message: 'Waktu libur harus di masa depan' });

// ---------- Workspace ----------

export const goalsSchema = z.object({ goals: z.string().trim().max(3000) });

export const accessLogQuery = z.object(pagination);

export type ProfileInput = z.infer<typeof profileSchema>;
export type CreateRateInput = z.infer<typeof createRateSchema>;
export type UpdateRateInput = z.infer<typeof updateRateSchema>;
export type CreateSlotsInput = z.infer<typeof createSlotsSchema>;
export type DocumentInput = z.infer<typeof documentSchema>;
export type PracticeHours = z.infer<typeof practiceHoursSchema>;
export type TimeOffInput = z.infer<typeof timeOffSchema>;
