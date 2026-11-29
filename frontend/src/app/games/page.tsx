'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Kodo } from '@/components/Kodo';
import { RequireRole } from '@/components/RequireRole';
import { SupportCard } from '@/components/SupportCard';
import { DressedFrog } from '@/components/dandan/DressedFrog';
import { RelaxDisclaimer } from '@/components/games/RelaxDisclaimer';
import { api } from '@/lib/api';
import type { Outfit } from '@/lib/dandan';
import { FROG_PALETTE, GAMES, type GameOverview, type GameSlug } from '@/lib/games';

const GAME_FROG: Record<GameSlug, keyof typeof FROG_PALETTE> = {
  'napas-tenang': 'biru',
  'rawat-kolam': 'hijau',
  'cari-katak': 'kuning',
  'warnai-katak': 'pink',
};

const PREVIEW_OUTFIT: Outfit = {
  body: 'hijau',
  face: ['blush'],
  outfit: 'cardigan',
  hat: 'straw',
  accessories: ['butterfly'],
  scene: ['pond'],
  theme: null,
};

function GamesHub() {
  const [overview, setOverview] = useState<GameOverview | null>(null);

  useEffect(() => {
    api<GameOverview>('/games/overview')
      .then(setOverview)
      .catch(() => setOverview(null));
  }, []);

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[32px] bg-linear-to-br from-sky via-mint to-sage px-6 py-7 sm:px-10 sm:py-9">
        <span aria-hidden className="absolute -top-12 -left-8 h-40 w-40 rounded-full bg-white/30" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">Ruang Main Katak</h1>
            <p className="mt-2 max-w-md text-slate-700">
              Game singkat 1–3 menit untuk menenangkan diri. Kami akan menanyakan suasana hatimu sebelum dan sesudah
              bermain, supaya kamu bisa melihat perubahannya.
            </p>
          </div>
          <div aria-hidden className="flex shrink-0 items-end gap-1">
            {(['lavender', 'biru', 'hijau', 'kuning', 'pink'] as const).map((c, i) => (
              <Kodo
                key={c}
                colors={FROG_PALETTE[c]}
                className={`${i === 2 ? 'h-16 w-20' : 'h-11 w-14'} motion-safe:animate-kodo-bob`}
              />
            ))}
          </div>
        </div>
      </section>

      <RelaxDisclaimer />
      {overview?.support && <SupportCard title="Sepertinya akhir-akhir ini terasa berat." />}

      <Link
        href="/games/dandani-kodo"
        className="group flex items-center gap-4 rounded-[28px] border border-white/70 bg-linear-to-r from-blush via-cream to-butter p-4 shadow-sm transition duration-300 ease-out hover:-translate-y-1 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:gap-6 sm:p-5"
      >
        <DressedFrog outfit={PREVIEW_OUTFIT} mood={null} className="w-24 shrink-0 rounded-2xl sm:w-32" />
        <span className="flex flex-1 flex-col">
          <span className="mb-1 self-start rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold text-teal-800">Baru</span>
          <span className="text-base font-extrabold text-slate-900">Dandani Kodo</span>
          <span className="mt-1 text-sm text-slate-700">
            Pilih warna, baju, topi, dan aksesori untuk Kodo. Item dibuka dengan biji teratai dari kebiasaan kecil seperti
            check-in suasana hati, jurnal syukur, atau satu sesi napas.
          </span>
          <span className="mt-2 text-xs font-semibold text-slate-700">Tanpa streak, tanpa hukuman, ada hadiah kecil setiap hari.</span>
        </span>
        <span aria-hidden className="self-end text-lg text-slate-700 transition-transform duration-300 group-hover:translate-x-1">
          →
        </span>
      </Link>

      <nav aria-label="Daftar game" className="grid gap-4 sm:grid-cols-2">
        {GAMES.map((g) => (
          <Link
            key={g.slug}
            href={`/games/${g.slug}`}
            className={`group flex gap-4 rounded-[28px] border border-white/70 p-5 shadow-sm transition duration-300 ease-out hover:-translate-y-1 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${g.tone}`}
          >
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/70">
              <Kodo colors={FROG_PALETTE[GAME_FROG[g.slug]]} className="h-11 w-13 transition-transform duration-300 group-hover:-rotate-6" />
            </span>
            <span className="flex flex-1 flex-col">
              {g.recommended && (
                <span className="mb-1 self-start rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                  Paling direkomendasikan
                </span>
              )}
              <span className="text-base font-extrabold text-slate-900">{g.title}</span>
              <span className="mt-1 text-sm text-slate-700">{g.tagline}</span>
              <span className="mt-2 text-xs font-semibold text-slate-700">Manfaat: {g.benefit}</span>
              <span aria-hidden className="mt-2 self-end text-lg text-slate-700 transition-transform duration-300 group-hover:translate-x-1">
                →
              </span>
            </span>
          </Link>
        ))}
      </nav>

      <p className="text-center text-sm text-slate-600">
        Perubahan suasana hati setelah bermain tampil di{' '}
        <Link href="/mood" className="font-semibold text-teal-700 hover:underline">
          dashboard Pantau Suasana Hati
        </Link>
        .
      </p>
    </div>
  );
}

export default function GamesPage() {
  return (
    <RequireRole roles={['USER']}>
      <GamesHub />
    </RequireRole>
  );
}
