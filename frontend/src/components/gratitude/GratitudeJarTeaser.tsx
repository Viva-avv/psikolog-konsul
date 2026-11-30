import Link from 'next/link';
import type { PaperColor, PaperShape } from '@/lib/types';
import { GratitudeJar } from './GratitudeJar';

const SAMPLE: Array<{ shape: PaperShape; color: PaperColor }> = [
  { shape: 'heart', color: 'peach' },
  { shape: 'star', color: 'lavender' },
  { shape: 'leaf', color: 'sage' },
  { shape: 'square', color: 'sky' },
  { shape: 'star', color: 'peach' },
  { shape: 'heart', color: 'sky' },
  { shape: 'leaf', color: 'lavender' },
  { shape: 'square', color: 'sage' },
];

/** Landing page preview for visitors: a sample jar only, nothing is stored. */
export function GratitudeJarTeaser() {
  return (
    <section
      aria-labelledby="jar-teaser-title"
      className="mx-auto mt-10 grid max-w-xl items-center gap-4 rounded-[28px] border border-white/70 bg-linear-to-br from-cream via-butter/70 to-blush/60 p-6 text-left shadow-sm sm:grid-cols-[9rem_minmax(0,1fr)]"
    >
      <div className="mx-auto w-32 pt-4 sm:w-36">
        <GratitudeJar
          papers={SAMPLE.map((p, i) => ({ ...p, id: `contoh-${i}`, position: i }))}
          label="Contoh Toples Bersyukur berisi delapan kertas terlipat"
        />
      </div>
      <div>
        <h2 id="jar-teaser-title" className="font-extrabold text-slate-900">
          Toples Bersyukur
        </h2>
        <p className="mt-1 text-sm text-slate-700">
          Tulis satu hal kecil yang kamu syukuri, lipat kertasnya, dan lihat toplesmu terisi pelan-pelan. Kapan pun
          perlu, ambil satu kenangan untuk dibaca lagi. Isinya hanya bisa dibaca olehmu.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <Link href="/register" className="btn-primary px-4 py-2">
            Mulai isi toplesmu
          </Link>
          <Link href="/login" className="font-semibold text-teal-800 hover:underline">
            Masuk
          </Link>
        </div>
        <p className="mt-2 text-xs text-slate-500">Contoh tampilan.</p>
      </div>
    </section>
  );
}
