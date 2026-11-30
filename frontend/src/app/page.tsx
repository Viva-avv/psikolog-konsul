import Link from 'next/link';
import { GratitudeJarTeaser } from '@/components/gratitude/GratitudeJarTeaser';

export default function HomePage() {
  return (
    <section className="py-12 text-center">
      <h1 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">Konsultasi dengan psikolog terverifikasi</h1>
      <p className="mx-auto mt-4 max-w-xl text-slate-600">
        Ceritakan apa yang Anda rasakan kepada asisten AI pendamping, isi pra-asesmen singkat, lalu booking sesi dengan
        psikolog yang sesuai.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/register" className="btn-primary">
          Mulai sekarang
        </Link>
        <Link href="/login" className="btn-secondary">
          Saya sudah punya akun
        </Link>
      </div>
      <Link
        href="/discover"
        className="mx-auto mt-10 block max-w-xl rounded-[28px] border border-white/70 bg-blush p-6 text-left shadow-sm transition duration-300 ease-out hover:-translate-y-1 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <strong className="text-slate-900">Temukan Dirimu →</strong>
        <p className="mt-1 text-sm text-slate-700">
          Tes mandiri gratis tanpa perlu daftar: tipe kepribadian, trauma masa lalu, patah hati, dan bahasa cinta.
        </p>
      </Link>
      <GratitudeJarTeaser />
    </section>
  );
}
