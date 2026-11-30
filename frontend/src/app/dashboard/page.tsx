'use client';

import Link from 'next/link';
import { RequireRole } from '@/components/RequireRole';
import { Kodo } from '@/components/Kodo';
import { GratitudeJarCard } from '@/components/gratitude/GratitudeJarCard';
import { useAuth } from '@/lib/auth-context';

const MENU = [
  {
    href: '/ai-chat',
    title: 'Cerita dengan AI pendamping',
    desc: 'Curhat dengan Teman Cerita kapan saja. Ia siap mendengarkan tanpa menghakimi.',
    icon: '💬',
    tone: 'bg-sage',
  },
  {
    href: '/mood',
    title: 'Pantau suasana hati',
    desc: 'Check-in harian, tulis jurnal, dan lihat pola perasaanmu.',
    icon: '🌤️',
    tone: 'bg-sky',
  },
  {
    href: '/games',
    title: 'Ruang Main Katak',
    desc: 'Game relaksasi singkat 1–3 menit untuk menenangkan diri.',
    icon: '🐸',
    tone: 'bg-mint',
  },
  {
    href: '/assessment',
    title: 'Pra-asesmen',
    desc: 'Kuesioner singkat untuk merangkum keluhanmu sebelum sesi.',
    icon: '📝',
    tone: 'bg-butter',
  },
  {
    href: '/discover',
    title: 'Temukan Dirimu',
    desc: 'Tes refleksi diri: kepribadian, luka lama, hingga bahasa cinta.',
    icon: '🔍',
    tone: 'bg-blush',
  },
  {
    href: '/psychologists',
    title: 'Cari psikolog',
    desc: 'Temukan psikolog terverifikasi yang cocok untukmu.',
    icon: '🌿',
    tone: 'bg-mint',
  },
  {
    href: '/bookings',
    title: 'Riwayat sesi',
    desc: 'Lihat jadwal, pembayaran, dan masuk ke ruang sesi.',
    icon: '📅',
    tone: 'bg-sky',
  },
  {
    href: '/settings/privacy',
    title: 'Privasi',
    desc: 'Atur persetujuan, unduh, atau hapus datamu.',
    icon: '🔒',
    tone: 'bg-white',
  },
];

export default function UserDashboardPage() {
  const { user } = useAuth();
  return (
    <RequireRole roles={['USER']}>
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-[32px] bg-linear-to-br from-mint via-sage to-sky px-6 py-7 sm:px-10 sm:py-9">
          <span aria-hidden className="absolute -top-10 -right-6 h-40 w-40 rounded-full bg-white/30" />
          <span aria-hidden className="absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-butter/40" />
          <div className="relative flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">Halo, {user?.fullName}!</h1>
              <p className="mt-2 max-w-md text-slate-700">
                Aku Kodo, teman kecilmu di Ruang Pulih. Pelan-pelan saja, mau mulai dari mana hari ini?
              </p>
            </div>
            <Kodo className="h-24 w-28 shrink-0 drop-shadow-sm motion-safe:animate-kodo-bob sm:h-32 sm:w-36" />
          </div>
        </section>

        <GratitudeJarCard />

        <nav aria-label="Menu" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MENU.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className={`group flex flex-col rounded-[28px] border border-white/70 p-5 shadow-sm transition duration-300 ease-out hover:-translate-y-1 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${m.tone}`}
            >
              <span
                aria-hidden
                className={`grid h-12 w-12 place-items-center rounded-2xl text-2xl ${m.tone === 'bg-white' ? 'bg-mint' : 'bg-white/70'}`}
              >
                {m.icon}
              </span>
              <span className="mt-4 text-base font-extrabold text-slate-900">{m.title}</span>
              <span className="mt-1 flex-1 text-sm text-slate-700">{m.desc}</span>
              <span
                aria-hidden
                className="mt-3 self-end text-lg text-slate-700 transition-transform duration-300 group-hover:translate-x-1"
              >
                →
              </span>
            </Link>
          ))}
        </nav>
      </div>
    </RequireRole>
  );
}
