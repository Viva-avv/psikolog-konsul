'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Kodo } from '@/components/Kodo';
import { LoginForm } from '@/components/LoginForm';
import { useAuth } from '@/lib/auth-context';

const SAFEGUARDS = [
  'Data klien hanya terbuka untuk psikolog yang identitas dan izinnya sudah diverifikasi.',
  'Wajib verifikasi dua langkah (aplikasi autentikator) sebelum membuka data klien.',
  'Sesi terkunci otomatis saat tidak aktif, dan setiap akses ke data klien tercatat.',
];

/** Sign-in for psychologists, kept apart from the dashboard: nothing about clients loads before this succeeds. */
export default function PsychologistLoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user?.role === 'PSYCHOLOGIST') router.replace('/psychologist/dashboard');
  }, [loading, user, router]);

  return (
    <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-[1fr_1.1fr]">
      <section className="relative overflow-hidden rounded-[28px] bg-linear-to-br from-mint via-sage to-sky p-6 sm:p-8">
        <Kodo className="h-16 w-20" />
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Portal Psikolog</h1>
        <p className="mt-2 text-sm text-slate-700">
          Masuk untuk melihat agenda hari ini, menyiapkan sesi, dan menulis catatan klien.
        </p>
        <ul className="mt-5 space-y-3 text-sm text-slate-800">
          {SAFEGUARDS.map((s) => (
            <li key={s} className="flex gap-2">
              <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/80 text-xs">
                ✓
              </span>
              {s}
            </li>
          ))}
        </ul>
      </section>

      <div className="card">
        <h2 className="mb-6 text-xl font-semibold">Masuk sebagai psikolog</h2>
        <LoginForm portal="PSYCHOLOGIST" onSuccess={() => router.push('/psychologist/dashboard')} />
        <p className="mt-6 text-center text-sm text-slate-600">
          Belum terdaftar?{' '}
          <Link href="/register?role=PSYCHOLOGIST" className="text-teal-700 hover:underline">
            Daftar sebagai psikolog
          </Link>
        </p>
        <p className="mt-2 text-center text-sm text-slate-600">
          Mencari bantuan?{' '}
          <Link href="/login" className="text-teal-700 hover:underline">
            Masuk sebagai pengguna
          </Link>
        </p>
      </div>
    </div>
  );
}
