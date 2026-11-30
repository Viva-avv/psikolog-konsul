import { formatIdr, formatRupiah } from '@/lib/format';
import type { PriceBreakdown as Amounts } from '@/lib/types';

/** What the client pays: the psychologist's rate plus the platform fee, then the total. */
export function PriceBreakdown({
  amounts,
  feeLabel,
  totalLabel = 'Total dibayar',
  className = '',
}: {
  amounts: Amounts;
  /** e.g. "5% + Rp2.000", shown next to the platform fee. */
  feeLabel?: string | null;
  totalLabel?: string;
  className?: string;
}) {
  return (
    <dl className={`grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm ${className}`}>
      <dt className="text-slate-600">Tarif psikolog</dt>
      <dd className="text-right">{formatRupiah(amounts.sessionFee)}</dd>
      <dt className="text-slate-600">Biaya layanan platform{feeLabel ? ` (${feeLabel})` : ''}</dt>
      <dd className="text-right">{formatIdr(amounts.platformFee)}</dd>
      <dt className="border-t border-slate-200 pt-1 font-bold text-slate-900">{totalLabel}</dt>
      <dd className="border-t border-slate-200 pt-1 text-right text-base font-extrabold text-slate-900">
        {formatRupiah(amounts.total)}
      </dd>
    </dl>
  );
}
