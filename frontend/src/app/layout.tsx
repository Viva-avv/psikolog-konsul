import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Nunito } from 'next/font/google';
import { AuthProvider } from '@/lib/auth-context';
import { Navbar } from '@/components/Navbar';
import './globals.css';

const nunito = Nunito({ subsets: ['latin'], variable: '--font-nunito', display: 'swap' });

export const metadata: Metadata = {
  title: 'Ruang Pulih — Konsultasi Psikolog Online',
  description: 'Konsultasi dengan psikolog terverifikasi, didampingi asisten AI.',
};

const hotline =
  'inline-flex items-center rounded-full bg-white px-3 py-0.5 font-extrabold text-red-700 shadow-xs ring-1 ring-red-200 transition hover:bg-red-50';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={nunito.variable}>
      <body className="flex min-h-screen flex-col bg-cream text-ink antialiased">
        <AuthProvider>
          <Navbar />
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">{children}</main>
          <footer className="border-t-2 border-blush bg-blush/70 px-4 py-4 text-center text-sm leading-7 text-slate-900">
            <p className="mx-auto max-w-5xl">
              <strong>Layanan ini bukan layanan darurat.</strong> Jika Anda dalam bahaya, hubungi{' '}
              <a href="tel:119" className={hotline}>
                119 ext. 8
              </a>{' '}
              (Hotline Kesehatan Jiwa Kemenkes) atau{' '}
              <a href="tel:112" className={hotline}>
                112
              </a>
              .
            </p>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
