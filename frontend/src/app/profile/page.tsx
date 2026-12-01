'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RequireRole } from '@/components/RequireRole';
import { PlusBadge } from '@/components/PlusBadge';
import { useAuth } from '@/lib/auth-context';
import { formatFullDate } from '@/lib/format';
import { PLUS_BENEFIT, PLUS_NAME, PLUS_PATH } from '@/lib/plus';

function Profile() {
  const { user, refreshUser } = useAuth();

  // The membership may have started or ended since sign-in.
  useEffect(() => {
    refreshUser().catch(() => undefined);
  }, [refreshUser]);

  if (!user) return null;
  const plus = user.plus;
  const items = [
    {
      href: PLUS_PATH,
      title: PLUS_NAME,
      plus: true,
      desc:
        plus?.active && plus.activeUntil
          ? `Aktif sampai ${formatFullDate(plus.activeUntil)}. Lihat manfaat dan kelola langganan.`
          : `${PLUS_BENEFIT} dan hiasan tambahan untuk Toples Bersyukur. Lihat manfaat dan harganya.`,
      tone: 'bg-linear-to-br from-[#efe9fa] via-blush/60 to-butter/70',
    },
    {
      href: '/settings/privacy',
      title: 'Privasi & data',
      plus: false,
      desc: 'Atur persetujuan, unduh, atau hapus datamu.',
      tone: 'bg-white/90',
    },
    {
      href: '/settings/security',
      title: 'Keamanan akun',
      plus: false,
      desc: 'Verifikasi email dan verifikasi dua langkah.',
      tone: 'bg-white/90',
    },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="card">
        <h1 className="text-xl font-extrabold text-slate-900">Profil</h1>
        <dl className="mt-3 grid grid-cols-[5rem_1fr] gap-y-1 text-sm">
          <dt className="text-slate-500">Nama</dt>
          <dd className="font-semibold text-slate-900">{user.fullName}</dd>
          <dt className="text-slate-500">Email</dt>
          <dd className="break-all">
            {user.email}
            {!user.emailVerified && <span className="text-slate-500"> (belum diverifikasi)</span>}
          </dd>
        </dl>
      </section>

      <nav aria-label="Pengaturan profil" className="space-y-3">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`group flex items-center justify-between gap-4 rounded-[24px] border border-white/70 p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${item.tone}`}
          >
            <span>
              <span className="flex items-center gap-2 font-extrabold text-slate-900">
                {item.title}
                {item.plus && plus?.active && <PlusBadge />}
              </span>
              <span className="mt-1 block text-sm text-slate-700">{item.desc}</span>
            </span>
            <span aria-hidden className="text-lg text-slate-700 transition-transform group-hover:translate-x-1">
              →
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <RequireRole roles={['USER']}>
      <Profile />
    </RequireRole>
  );
}
