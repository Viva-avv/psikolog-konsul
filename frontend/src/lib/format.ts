import type { BookingStatus } from './types';

const TZ = 'Asia/Jakarta';

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }).format(new Date(iso));

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ }).format(
    new Date(iso),
  );

/** With the year, e.g. for licence expiry dates. */
export const formatFullDate = (iso: string) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: TZ }).format(new Date(iso));

/** "Senin, 30 November 2026". */
export const formatWeekdayDate = (iso: string) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeZone: TZ }).format(new Date(iso));

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));

/** Always a currency amount, also for zero (revenue, fees). */
export const formatIdr = (amount: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount);

export const formatRupiah = (amount: number) => (amount === 0 ? 'Gratis' : formatIdr(amount));

/** "7,5% + Rp2.000", "Rp2.000", "5%", or null when there is no platform fee. */
export function describeFee(fee: { feePercentBps: number; feeFlat: number }): string | null {
  const parts = [
    fee.feePercentBps ? `${(fee.feePercentBps / 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%` : null,
    fee.feeFlat ? formatRupiah(fee.feeFlat) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' + ') : null;
}

/** Lowest total a client pays (rate + platform fee). */
export const formatFromPrice = (fromPrice: number | null) =>
  fromPrice === null ? 'Tarif belum tersedia' : fromPrice === 0 ? 'Gratis' : `mulai ${formatRupiah(fromPrice)}`;

export const modeLabel = (mode: 'CHAT' | 'VIDEO') => (mode === 'VIDEO' ? 'Video call' : 'Chat');

/**
 * Live preview while typing a rate. Mirrors backend/src/modules/pricing/pricing.ts; the server always recalculates
 * and its numbers are the ones shown before a booking is confirmed.
 */
export function previewQuote(sessionFee: number, fee: { feePercentBps: number; feeFlat: number }) {
  const platformFee = sessionFee > 0 ? Math.round((sessionFee * fee.feePercentBps) / 10_000) + fee.feeFlat : 0;
  return { sessionFee, platformFee, total: sessionFee + platformFee };
}

export const BOOKING_STATUS: Record<BookingStatus, { label: string; className: string }> = {
  PENDING_PAYMENT: { label: 'Menunggu pembayaran', className: 'bg-amber-100 text-amber-800' },
  CONFIRMED: { label: 'Terkonfirmasi', className: 'bg-teal-100 text-teal-800' },
  COMPLETED: { label: 'Selesai', className: 'bg-slate-200 text-slate-700' },
  CANCELLED: { label: 'Dibatalkan', className: 'bg-red-100 text-red-700' },
  EXPIRED: { label: 'Kedaluwarsa', className: 'bg-slate-100 text-slate-500' },
};
