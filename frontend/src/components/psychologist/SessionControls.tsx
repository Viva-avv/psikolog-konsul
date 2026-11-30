'use client';

import Link from 'next/link';
import { StatusBadge } from '@/components/StatusBadge';
import { formatTime } from '@/lib/format';
import type { BookingStatus } from '@/lib/types';

export { modeLabel } from '@/lib/format';

/** "dalam 25 menit", "sedang berlangsung", "2 jam lalu". */
export function relativeTime(startAt: string, endAt: string, now: number) {
  const start = new Date(startAt).getTime();
  const end = new Date(endAt).getTime();
  if (now >= start && now <= end) return 'sedang berlangsung';
  const diff = Math.round((start - now) / 60_000);
  const abs = Math.abs(diff);
  const text = abs < 60 ? `${abs} menit` : abs < 48 * 60 ? `${Math.round(abs / 60)} jam` : `${Math.round(abs / 1440)} hari`;
  return diff > 0 ? `dalam ${text}` : `${text} lalu`;
}

/** Confirmation as the psychologist sees it: payment confirms the booking, "Terima" confirms attendance. */
export function ConfirmationBadge({ status, acceptedAt }: { status: BookingStatus; acceptedAt: string | null }) {
  if (status !== 'CONFIRMED') return <StatusBadge status={status} />;
  return acceptedAt ? (
    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-900">Dikonfirmasi</span>
  ) : (
    <span className="rounded-full bg-butter px-2 py-0.5 text-xs font-medium text-amber-900">Menunggu konfirmasi Anda</span>
  );
}

interface StartProps {
  booking: { id: string; status: BookingStatus; sessionOpensAt: string; sessionClosesAt: string };
  now: number;
  className?: string;
}

/** Enabled only while the session room is open (10 minutes before start until 15 minutes after the end). */
export function StartSessionButton({ booking, now, className = '' }: StartProps) {
  const opens = new Date(booking.sessionOpensAt).getTime();
  const closes = new Date(booking.sessionClosesAt).getTime();
  if (booking.status !== 'CONFIRMED' || now > closes) return null;
  if (now < opens) {
    return (
      <span className={`inline-flex flex-col ${className}`}>
        <button type="button" disabled className="btn-primary">
          Mulai sesi
        </button>
        <span className="mt-1 text-xs text-slate-500">Ruang dibuka {formatTime(booking.sessionOpensAt)} WIB</span>
      </span>
    );
  }
  return (
    <Link href={`/session/${booking.id}`} className={`btn-primary ${className}`}>
      Mulai sesi
    </Link>
  );
}
