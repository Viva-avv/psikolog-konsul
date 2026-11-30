'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { hasClientDataClearance } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

/**
 * Renders client data only for approved psychologists with two-step verification. Mirrors the API rule, which is
 * what actually protects the data; this only explains what is missing.
 */
export function ClientDataGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (hasClientDataClearance(user)) return <>{children}</>;

  const approved = user?.psychologistProfile?.verificationStatus === 'VERIFIED';
  const steps = [
    {
      done: approved,
      text: 'Akun disetujui setelah identitas dan izin praktik diverifikasi',
      href: '/psychologist/services',
      cta: 'Lihat status verifikasi',
    },
    {
      done: Boolean(user?.twoFactorEnabled),
      text: 'Verifikasi dua langkah aktif',
      href: '/psychologist/security',
      cta: 'Aktifkan sekarang',
    },
  ];
  return (
    <section className="card space-y-3" aria-labelledby="locked-heading">
      <h2 id="locked-heading" className="text-lg font-semibold">
        Data klien masih terkunci
      </h2>
      <p className="text-sm text-slate-600">
        Anda tetap bisa melengkapi profil, layanan, dokumen, dan jadwal. Data klien terbuka setelah dua syarat ini
        terpenuhi:
      </p>
      <ul className="space-y-2 text-sm">
        {steps.map((s) => (
          <li key={s.text} className="flex flex-wrap items-center gap-2">
            <span
              aria-hidden
              className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${s.done ? 'bg-teal-100 text-teal-900' : 'bg-butter text-amber-900'}`}
            >
              {s.done ? '✓' : '!'}
            </span>
            <span className={s.done ? 'text-slate-500' : 'text-slate-900'}>
              {s.text}
              <span className="sr-only">{s.done ? ' (sudah)' : ' (belum)'}</span>
            </span>
            {!s.done && (
              <Link href={s.href} className="text-teal-700 hover:underline">
                {s.cta}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
