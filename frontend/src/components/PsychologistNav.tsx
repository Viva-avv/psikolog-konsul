'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/psychologist/dashboard', label: 'Sesi' },
  { href: '/psychologist/schedule', label: 'Jadwal' },
  { href: '/psychologist/profile', label: 'Profil' },
  { href: '/psychologist/documents', label: 'Dokumen STR/SIPP' },
];

export function PsychologistNav() {
  const pathname = usePathname();
  return (
    <nav className="mb-6 flex flex-wrap gap-2 text-sm font-semibold">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`rounded-full px-4 py-1.5 transition ${
            pathname === l.href ? 'bg-sage text-slate-900' : 'bg-white/70 text-slate-600 hover:bg-mint hover:text-slate-900'
          }`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
