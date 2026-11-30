'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/psychologist/dashboard', label: 'Agenda', match: ['/psychologist/dashboard', '/psychologist/sessions'] },
  { href: '/psychologist/schedule', label: 'Jadwal & ketersediaan' },
  { href: '/psychologist/clients', label: 'Klien saya' },
  { href: '/psychologist/services', label: 'Layanan & Tarif' },
  { href: '/psychologist/profile', label: 'Profil' },
  { href: '/psychologist/documents', label: 'Dokumen izin' },
  { href: '/psychologist/security', label: 'Privasi & keamanan' },
];

export function PsychologistNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Portal psikolog" className="mb-6 flex flex-wrap gap-2 text-sm font-semibold">
      {LINKS.map((l) => {
        const active = (l.match ?? [l.href]).some((p) => pathname === p || pathname.startsWith(`${p}/`));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-full px-4 py-1.5 transition ${
              active ? 'bg-sage text-slate-900' : 'bg-white/70 text-slate-600 hover:bg-mint hover:text-slate-900'
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
