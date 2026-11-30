import { SERVICE_INFO } from '@/lib/labels';
import type { ServiceType } from '@/lib/types';

/** Services a psychologist is approved for (licences checked), shown to clients. */
export function ServiceBadges({ services }: { services: ServiceType[] }) {
  if (!services.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {services.map((s) => (
        <span key={s} title={`Izin diperiksa: ${SERVICE_INFO[s].needs}`} className="rounded-full bg-sky px-2 py-0.5 text-xs font-semibold text-slate-800">
          ✓ {SERVICE_INFO[s].short}
        </span>
      ))}
    </div>
  );
}
