/*
 * Pricing (independent model). The psychologist's rate is what they charge for the session; the platform fee, set by
 * the admin and shown to clients as "biaya admin", is added on top of it. Ruang Pulih Plus members do not pay the
 * platform fee; the psychologist's rate never changes. Free sessions (rate 0) stay free. All amounts are whole rupiah.
 */
import { AppError } from '../../lib/errors';

export const RATE_DURATIONS = [30, 45, 60, 90, 120] as const;
export const MAX_RATE = 10_000_000;
export const MAX_FEE_PERCENT_BPS = 3_000; // 30%
export const MAX_FEE_FLAT = 100_000;

export interface FeeSettings {
  /** Basis points: 500 = 5%. */
  feePercentBps: number;
  feeFlat: number;
}

export interface Quote {
  sessionFee: number;
  platformFee: number;
  total: number;
}

export function platformFeeFor(sessionFee: number, fee: FeeSettings): number {
  if (sessionFee <= 0) return 0;
  return Math.round((sessionFee * fee.feePercentBps) / 10_000) + fee.feeFlat;
}

export function quote(sessionFee: number, fee: FeeSettings): Quote {
  const platformFee = platformFeeFor(sessionFee, fee);
  return { sessionFee, platformFee, total: sessionFee + platformFee };
}

export interface BookingQuote extends Quote {
  /** Platform fee a Ruang Pulih Plus member does not pay (0 for everyone else). */
  platformFeeWaived: number;
}

/** What one client pays: Plus members get the platform fee waived ("Bebas biaya admin konsultasi"). */
export function bookingQuote(sessionFee: number, fee: FeeSettings, plus: boolean): BookingQuote {
  const q = quote(sessionFee, fee);
  return plus
    ? { sessionFee, platformFee: 0, platformFeeWaived: q.platformFee, total: sessionFee }
    : { ...q, platformFeeWaived: 0 };
}

export const formatRupiah = (amount: number) =>
  amount === 0
    ? 'Gratis'
    : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount);

export interface BookableRate {
  psychologistId: string;
  active: boolean;
  serviceApproved: boolean;
  durationMinutes: number;
  price: number;
}

const totalText = (total: number) => (total === 0 ? 'Rp0 (gratis)' : formatRupiah(total));

/**
 * Price of booking `rate` on `slot`, as it would be charged now. The client must have confirmed exactly this total;
 * otherwise the rate, the platform fee, or their Plus membership changed after they saw it and they have to review
 * the new total.
 */
export function priceBooking(
  rate: BookableRate | null,
  slot: { psychologistId: string; startAt: Date; endAt: Date },
  fee: FeeSettings,
  expectedTotal: number,
  plus = false,
): BookingQuote {
  if (!rate || !rate.active || !rate.serviceApproved || rate.psychologistId !== slot.psychologistId) {
    throw new AppError(404, 'RATE_UNAVAILABLE', 'Tarif ini sudah tidak tersedia. Pilih tarif lain.');
  }
  const minutes = Math.round((slot.endAt.getTime() - slot.startAt.getTime()) / 60_000);
  if (minutes !== rate.durationMinutes) {
    throw new AppError(400, 'DURATION_MISMATCH', `Jadwal ini ${minutes} menit, sedangkan tarif yang dipilih untuk ${rate.durationMinutes} menit`);
  }
  const q = bookingQuote(rate.price, fee, plus);
  if (q.total !== expectedTotal) {
    const membershipChanged = bookingQuote(rate.price, fee, !plus).total === expectedTotal;
    const reason = !membershipChanged
      ? 'Tarif berubah sejak halaman dibuka.'
      : plus
        ? 'Kamu sekarang anggota Ruang Pulih Plus, jadi biaya admin konsultasi Rp0.'
        : 'Masa Ruang Pulih Plus kamu sudah berakhir, jadi biaya admin berlaku lagi.';
    throw new AppError(
      409,
      'PRICE_CHANGED',
      `${reason} Total yang harus dibayar sekarang ${totalText(q.total)}. Periksa lagi sebelum mengonfirmasi.`,
    );
  }
  return q;
}
